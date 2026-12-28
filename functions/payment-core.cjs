'use strict';
const {createHmac,timingSafeEqual}=require('node:crypto');
const PLANS=Object.freeze({
 in_1m:{name:'1 Month',amount:9900,currency:'INR',months:1},
 in_3m:{name:'3 Months',amount:24900,currency:'INR',months:3},
 in_6m:{name:'6 Months',amount:39900,currency:'INR',months:6},
 in_1y:{name:'1 Year',amount:59900,currency:'INR',months:12},
 in_2y:{name:'2 Years',amount:99900,currency:'INR',months:24},
 in_3y:{name:'3 Years',amount:129900,currency:'INR',months:36},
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
function cleanText(value,max){
 return typeof value==='string'?value.trim().slice(0,max):'';
}
function customerDetails(value){
 if(value==null)return null; // Older checkout clients remain compatible.
 if(typeof value!=='object'||Array.isArray(value))throw Error('Invalid customer details.');
 const fullName=cleanText(value.fullName,120),city=cleanText(value.city,100),
 phone=cleanText(value.phone,32),country=cleanText(value.country,80);
 if(!fullName||!city||!country||!/^\+?[0-9 ()-]{7,32}$/.test(phone)||phone.replace(/\D/g,'').length<7||phone.replace(/\D/g,'').length>15)throw Error('Enter your full name, city, country and valid phone number.');
 return {fullName,city,phone,country};
}
function pendingRequest(record,paymentId,now,payment){
 const customer={...(record.customer||{})};
 if(!customer.fullName&&record.accountName)customer.fullName=cleanText(record.accountName,120);
 if(payment?.contact)customer.paymentContact=cleanText(payment.contact,32);
 return {uid:record.uid,email:record.email||'',accountName:cleanText(record.accountName,120),orderId:record.orderId,planId:record.planId,name:record.name,amount:record.amount,currency:record.currency,months:record.months,paymentId,createdAt:record.createdAt,receivedAt:now,status:'pending',...(Object.keys(customer).length?{customer}:{})};
}
// A Firebase transaction can see null before the remote value is loaded.
// Returning the current value (including null) requests a server comparison;
// returning undefined would abort before the persisted payment is read.
function lockReview(old,uid,operation,now){
 if(!old||!(old.status==='pending'||(old.status==='processing'&&old.processingUntil<=now)))return old??null;
 return {...old,status:'processing',processingUntil:now+120000,processingBy:uid,operation,lastReviewError:null};
}
function rejectReview(old,uid,operation,now){
 return old?.status==='pending'?{...old,status:'rejected',reviewedBy:uid,reviewedAt:now,operation}:old??null;
}
function orderMatchesRequest(record,pending){
 return !!record&&!!pending&&typeof record.uid==='string'&&record.uid.length>0&&record.uid.length<=128&&
  !/[.#$\[\]\/]/.test(record.uid)&&record.orderId===pending.orderId&&
  typeof record.email==='string'&&record.email.length>0&&record.email===pending.email&&
  (pending.uid==null||pending.uid===record.uid)&&record.planId===pending.planId&&
  record.amount===pending.amount&&record.currency===pending.currency&&record.months===pending.months;
}
function completeReview(old,uid,operation,expiry,now,ownerUid){
 return old?.status==='processing'&&old.operation===operation?{...old,uid:ownerUid,status:'approved',reviewedBy:uid,reviewedAt:now,accessUntil:expiry,processingUntil:0,lastReviewError:null}:old??null;
}
function releaseReview(old,operation,message){
 return old?.status==='processing'&&old.operation===operation?{...old,status:'pending',processingUntil:0,lastReviewError:message}:old??null;
}
module.exports={ADMIN_EMAILS,isPaymentAdmin,pendingRequest,customerDetails,cleanText,lockReview,rejectReview,completeReview,releaseReview,orderMatchesRequest,PLANS,planFor,verifyHmac,orderIdValid,paymentIdValid,checkCaptured,applyPayment};
