'use strict';
const {createHmac,timingSafeEqual}=require('node:crypto');
const PLANS=Object.freeze({
 in_1m:{name:'1 Month',amount:2900,currency:'INR',months:1},
 in_3m:{name:'3 Months',amount:4900,currency:'INR',months:3},
 in_1y:{name:'1 Year',amount:9900,currency:'INR',months:12},
 gl_3m:{name:'3 Months',amount:129,currency:'USD',months:3},
 gl_1y:{name:'1 Year',amount:249,currency:'USD',months:12}
});
function planFor(id){return Object.hasOwn(PLANS,id)?PLANS[id]:null;}
function verifyHmac(message,signature,secret){
 if(typeof signature!=='string'||!/^[0-9a-f]{64}$/i.test(signature)||!secret)return false;
 const expected=createHmac('sha256',secret).update(message).digest();
 return timingSafeEqual(expected,Buffer.from(signature,'hex'));
}
const orderIdValid=id=>typeof id==='string'&&/^order_[a-zA-Z0-9]{1,100}$/.test(id);
const paymentIdValid=id=>typeof id==='string'&&/^pay_[a-zA-Z0-9]{1,100}$/.test(id);
function checkCaptured(record,order,payment){
 return !!record && order?.id===record.orderId && order.status==='paid' &&
 order.amount===record.amount && order.currency===record.currency && order.amount_paid===record.amount &&
 paymentIdValid(payment?.id) && payment.order_id===record.orderId && payment.status==='captured' &&
 payment.amount===record.amount && payment.currency===record.currency &&
 (payment.amount_refunded||0)===0;
}
// One RTDB transaction updates the legacy entitlement and its idempotency marker.
// Replaying the same order cannot add more time, even if callback and webhook race.
function applyPayment(user,record,paymentId,when){
 const data=user&&typeof user==='object'?user:{};
 if(data.verifiedPayments?.[record.orderId])return data;
 const old=typeof data.planExpiry==='number'&&Number.isFinite(data.planExpiry)?data.planExpiry:0;
 const expiry=Math.max(when,old)+record.months*30*86400000;
 return {...data,...(!data.email&&record.email?{email:record.email}:{}),accessLevel:'pro',plan:record.name,planExpiry:expiry,lastPaymentId:paymentId,updatedAt:when,
 verifiedPayments:{...(data.verifiedPayments||{}),[record.orderId]:{paymentId,planId:record.planId,amount:record.amount,currency:record.currency,activatedAt:when,expiry}}};
}
const ADMIN_EMAILS=['educateindiainstitute@gmail.com','pankajkumarmahto1009@gmail.com'];
function isPaymentAdmin(auth){return auth?.token?.email_verified===true&&ADMIN_EMAILS.includes(auth.token.email);}
function pendingRequest(record,paymentId,now){
 return {uid:record.uid,email:record.email||'',orderId:record.orderId,planId:record.planId,name:record.name,amount:record.amount,currency:record.currency,months:record.months,paymentId,createdAt:record.createdAt,receivedAt:now,status:'pending'};
}
module.exports={ADMIN_EMAILS,isPaymentAdmin,pendingRequest,PLANS,planFor,verifyHmac,orderIdValid,paymentIdValid,checkCaptured,applyPayment};
