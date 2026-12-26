'use strict';
const {createHmac,timingSafeEqual}=require('node:crypto');
const PLANS=Object.freeze({
 in_1m:{name:'1 Month Access',amount:12900,currency:'INR',months:1},
 in_3m:{name:'3 Months Access',amount:29900,currency:'INR',months:3},
 in_1y:{name:'1 Year Access',amount:69900,currency:'INR',months:12},
 gl_1m:{name:'1 Month Access',amount:400,currency:'USD',months:1},
 gl_3m:{name:'3 Months Access',amount:900,currency:'USD',months:3},
 gl_1y:{name:'1 Year Access',amount:1900,currency:'USD',months:12}
});
function planFor(id){return typeof id==='string'&&Object.hasOwn(PLANS,id)?PLANS[id]:null;}
function verifyHmac(message,signature,secret){
 if(typeof signature!=='string'||!/^[0-9a-f]{64}$/i.test(signature)||!secret)return false;
 return timingSafeEqual(createHmac('sha256',secret).update(message).digest(),Buffer.from(signature,'hex'));
}
const orderIdValid=id=>typeof id==='string'&&/^order_[a-zA-Z0-9]{1,100}$/.test(id);
const paymentIdValid=id=>typeof id==='string'&&/^pay_[a-zA-Z0-9]{1,100}$/.test(id);
function checkCaptured(record,order,payment,paymentId){
 return !!record&&order?.id===record.orderId&&order.status==='paid'&&order.amount===record.amount&&order.amount_paid===record.amount&&order.currency===record.currency&&paymentIdValid(paymentId)&&payment?.id===paymentId&&payment.order_id===record.orderId&&payment.status==='captured'&&payment.amount===record.amount&&payment.currency===record.currency&&payment.amount_refunded===0;
}
// The native Profs portal already treats YYYY-MM-DD as an inclusive expiry day.
// Clamp to the last day of the destination month, avoiding JS month rollover.
function nextExpiry(previous,months,now){
 const today=new Date(now).toISOString().slice(0,10);
 const existing=typeof previous==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(previous)&&Number.isFinite(Date.parse(previous))&&new Date(previous).toISOString().slice(0,10)===previous?previous:'';
 const base=new Date((existing>today?existing:today)+'T00:00:00.000Z');
 const day=base.getUTCDate();base.setUTCDate(1);base.setUTCMonth(base.getUTCMonth()+months);
 const max=new Date(Date.UTC(base.getUTCFullYear(),base.getUTCMonth()+1,0)).getUTCDate();
 base.setUTCDate(Math.min(day,max));return base.toISOString().slice(0,10);
}
function applyPayment(user,record,paymentId,now){
 const old=user&&typeof user==='object'?user:{};
 const ledger=old.profs_verified_payments||{};
 if(ledger[record.orderId])return old;
 const sub=old.subscription&&typeof old.subscription==='object'?old.subscription:{};
 const validUntil=nextExpiry(sub.status==='active'?sub.validUntil:null,record.months,now);
 // New purchases get authoritative time-based expiry; date field remains for old clients.
 const validUntilMs=Date.parse(validUntil+'T00:00:00Z')+86400000;
 return {...old,subscription:{...sub,status:'active',planName:record.name,validUntil,validUntilMs,paymentId,purchaseDate:new Date(now).toISOString()},profs_verified_payments:{...ledger,[record.orderId]:{paymentId,planId:record.planId,amount:record.amount,currency:record.currency,validUntil,validUntilMs,activatedAt:now}}};
}
function nativeUser(auth){return !!auth?.uid&&typeof auth.uid==='string'&&!auth.uid.startsWith('medpyq_bridge_')&&auth.token?.medpyqBridge!==true;}
function verifiedProfsIdentity(decoded,projectId){
 const auth=decoded&&{uid:decoded.uid,token:decoded};
 return nativeUser(auth)&&typeof projectId==='string'&&decoded.aud===projectId&&decoded.iss==='https://securetoken.google.com/'+projectId&&/^[A-Za-z0-9_-]{1,128}$/.test(decoded.uid)?auth:null;
}
module.exports={verifiedProfsIdentity,PLANS,planFor,verifyHmac,orderIdValid,paymentIdValid,checkCaptured,nextExpiry,applyPayment,nativeUser};
