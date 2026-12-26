'use strict';
const {onCall,onRequest,HttpsError}=require('firebase-functions/v2/https');
const {defineSecret}=require('firebase-functions/params');
const {initializeApp}=require('firebase-admin/app');
const {getDatabase}=require('firebase-admin/database');
const {randomBytes}=require('node:crypto');
const {planFor,verifyHmac,orderIdValid,paymentIdValid,checkCaptured,applyPayment,nativeUser}=require('./payment-core.cjs');
initializeApp();
const db=getDatabase(),key=defineSecret('PROFS_RAZORPAY_KEY_ID'),secret=defineSecret('PROFS_RAZORPAY_KEY_SECRET'),webhook=defineSecret('PROFS_RAZORPAY_WEBHOOK_SECRET');
const options={region:'us-central1',minInstances:0,maxInstances:2,memory:'256MiB',timeoutSeconds:30,secrets:[key,secret]};
const orderRef=id=>db.ref('profs_payment_orders/'+id);
const receiptRef=(uid,id)=>db.ref('users/'+uid+'/profs_verified_payments/'+id);
function requireNative(request){if(!nativeUser(request.auth))throw new HttpsError('permission-denied','Sign in with your Profs Prep account.');return request.auth.uid;}
async function razorpay(path,body){
 const result=await fetch('https://api.razorpay.com/v1/'+path,{method:body?'POST':'GET',headers:{Authorization:'Basic '+Buffer.from(key.value()+':'+secret.value()).toString('base64'),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});
 if(!result.ok)throw Error('Payment gateway request failed: '+result.status);
 return result.json();
}
exports.createProfsOrder=onCall(options,async request=>{
 const uid=requireNative(request),planId=request.data?.planId,plan=planFor(planId),now=Date.now();
 if(!plan)throw new HttpsError('invalid-argument','Invalid plan.');
 // Use native country profile to preserve the portal's price selection rather than trusting a client price.
 const profile=(await db.ref('users/'+uid+'/profile').get()).val();
 const region=profile?(String(profile.country||'').toLowerCase()==='india'?'in_':'gl_'):'in_';
 if(!planId.startsWith(region))throw new HttpsError('failed-precondition','Your country and plan do not match. Reload checkout.');
 const rate=await db.ref('profs_order_limits/'+uid).transaction(last=>typeof last==='number'&&now-last<15000?undefined:now);
 if(!rate.committed)throw new HttpsError('resource-exhausted','Wait a few seconds before trying again.');
 try{
  const order=await razorpay('orders',{amount:plan.amount,currency:plan.currency,receipt:'profs_'+randomBytes(14).toString('hex')});
  if(!orderIdValid(order?.id)||order.amount!==plan.amount||order.currency!==plan.currency)throw Error('Unexpected order');
  await orderRef(order.id).set({uid,email:request.auth.token.email||'',orderId:order.id,planId,...plan,createdAt:now});
  return {orderId:order.id,keyId:key.value(),amount:plan.amount,currency:plan.currency};
 }catch(err){console.error('Profs create order failed',err.message);throw new HttpsError('unavailable','Unable to start payment.');}
});
async function fulfill(record,paymentId){
 const prior=(await receiptRef(record.uid,record.orderId).get()).val();
 if(prior){if(prior.paymentId!==paymentId)throw Error('Order already fulfilled with a different payment');return {status:'active',validUntil:prior.validUntil,paymentId};}
 const [order,payment]=await Promise.all([razorpay('orders/'+record.orderId),razorpay('payments/'+paymentId)]);
 if(!checkCaptured(record,order,payment,paymentId))return {status:'pending_verification'};
 const tx=await db.ref('users/'+record.uid).transaction(old=>applyPayment(old,record,paymentId,Date.now()));
 const receipt=tx.snapshot.child('profs_verified_payments/'+record.orderId).val();
 if(!tx.committed||receipt?.paymentId!==paymentId)throw Error('Subscription activation not confirmed');
 // Best effort summary: receipt and subscription above are the atomic source of truth.
 try{await orderRef(record.orderId).update({status:'active',paymentId,validUntil:receipt.validUntil,activatedAt:receipt.activatedAt});}catch(err){console.warn('Profs order summary unavailable',err.message);}
 return {status:'active',validUntil:receipt.validUntil,paymentId};
}
exports.verifyProfsOrder=onCall(options,async request=>{
 const uid=requireNative(request),{orderId,paymentId,signature}=request.data||{};
 if(!orderIdValid(orderId)||!paymentIdValid(paymentId))throw new HttpsError('invalid-argument','Invalid payment details.');
 const record=(await orderRef(orderId).get()).val();
 if(!record||record.uid!==uid||!verifyHmac(record.orderId+'|'+paymentId,signature,secret.value()))throw new HttpsError('permission-denied','Payment verification failed.');
 try{return await fulfill(record,paymentId);}catch(err){console.error('Profs verification failed',err.message);throw new HttpsError('unavailable','Payment verification pending. Do not pay again.');}
});
exports.profsOrderStatus=onCall(options,async request=>{
 const uid=requireNative(request),id=request.data?.orderId;
 if(!orderIdValid(id))throw new HttpsError('invalid-argument','Invalid order.');
 const record=(await orderRef(id).get()).val();
 if(!record||record.uid!==uid)throw new HttpsError('permission-denied','Order not found.');
 const receipt=(await receiptRef(uid,id).get()).val();
 if(receipt)return {status:'active',validUntil:receipt.validUntil,paymentId:receipt.paymentId};
 // Recovery when callback or webhook was interrupted. Rate-limit gateway queries.
 const now=Date.now(),rate=await db.ref('profs_status_limits/'+uid+'/'+id).transaction(last=>typeof last==='number'&&now-last<20000?undefined:now);
 if(!rate.committed)return {status:'pending_verification'};
 try{
  const order=await razorpay('orders/'+id);
  if(order.status!=='paid')return {status:'pending_verification'};
  const payments=await razorpay('orders/'+id+'/payments');
  const captured=payments.items?.find(p=>checkCaptured(record,order,p,p.id));
  return captured?await fulfill(record,captured.id):{status:'pending_verification'};
 }catch(err){console.warn('Profs payment recovery failed',err.message);return {status:'pending_verification'};}
});
exports.profsPaymentWebhook=onRequest({...options,secrets:[key,secret,webhook]},async(req,res)=>{
 if(req.method!=='POST')return res.status(405).send('Method not allowed');
 if(!Buffer.isBuffer(req.rawBody)||!verifyHmac(req.rawBody,req.get('x-razorpay-signature'),webhook.value()))return res.status(401).send('Invalid signature');
 if(req.body?.event!=='payment.captured')return res.status(200).send('Ignored');
 const payment=req.body?.payload?.payment?.entity;
 if(!orderIdValid(payment?.order_id)||!paymentIdValid(payment?.id))return res.status(400).send('Invalid event');
 try{
  const record=(await orderRef(payment.order_id).get()).val();
  if(!record)return res.status(200).send('Ignored: not a Profs order');
  const result=await fulfill(record,payment.id);
  return result.status==='active'?res.status(200).send('OK'):res.status(503).send('Await capture');
 }catch(err){console.error('Profs webhook retry',err.message);return res.status(503).send('Retry');}
});
