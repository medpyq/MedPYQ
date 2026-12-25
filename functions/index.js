'use strict';
const {onCall,onRequest,HttpsError}=require('firebase-functions/v2/https');
const {defineSecret}=require('firebase-functions/params');
const {initializeApp}=require('firebase-admin/app');
const {getDatabase}=require('firebase-admin/database');
const {randomBytes}=require('node:crypto');
const {planFor,verifyHmac,orderIdValid,paymentIdValid,checkCaptured,applyPayment}=require('./payment-core.cjs');
initializeApp();
const db=getDatabase();
const apiKey=defineSecret('RAZORPAY_KEY_ID');
const apiSecret=defineSecret('RAZORPAY_KEY_SECRET');
const hookSecret=defineSecret('RAZORPAY_WEBHOOK_SECRET');
const options={region:'us-central1',minInstances:0,maxInstances:3,memory:'256MiB',timeoutSeconds:30,secrets:[apiKey,apiSecret]};
async function razorpay(path,body){
 const result=await fetch('https://api.razorpay.com/v1/'+path,{
  method:body?'POST':'GET',headers:{Authorization:'Basic '+Buffer.from(apiKey.value()+':'+apiSecret.value()).toString('base64'),'Content-Type':'application/json'},
  ...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)
 });
 if(!result.ok)throw new Error('Razorpay request failed: '+result.status);
 return result.json();
}
const orderRef=id=>db.ref('payment_orders/'+id);
exports.createPaymentOrder=onCall(options,async request=>{
 if(!request.auth)throw new HttpsError('unauthenticated','Sign in first.');
 const planId=request.data?.planId,plan=planFor(planId);
 if(!plan)throw new HttpsError('invalid-argument','Invalid plan.');
 const uid=request.auth.uid,now=Date.now();
 const rate=await db.ref('payment_order_limits/'+uid).transaction(last=>typeof last==='number'&&now-last<10000?undefined:now);
 if(!rate.committed)throw new HttpsError('resource-exhausted','Wait a few seconds before trying again.');
 try{
  const order=await razorpay('orders',{amount:plan.amount,currency:plan.currency,receipt:'mp_'+randomBytes(15).toString('hex')});
  if(!orderIdValid(order?.id)||order.amount!==plan.amount||order.currency!==plan.currency)throw Error('Unexpected order data');
  await orderRef(order.id).set({uid,email:request.auth.token.email||"",orderId:order.id,planId,...plan,createdAt:now});
  return {orderId:order.id,keyId:apiKey.value(),amount:plan.amount,currency:plan.currency};
 }catch(err){console.error('createPaymentOrder failed',err.message);throw new HttpsError('unavailable','Unable to start payment. Please try again.');}
});
async function fulfill(record,paymentId){
 const [order,payment]=await Promise.all([razorpay('orders/'+record.orderId),razorpay('payments/'+paymentId)]);
 if(!checkCaptured(record,order,payment))return {status:'pending'};
 const now=Date.now();
 const tx=await db.ref('users/'+record.uid).transaction(old=>applyPayment(old,record,paymentId,now));
 if(!tx.committed)throw Error('Activation transaction failed');
 const receipt=tx.snapshot.child('verifiedPayments/'+record.orderId).val();
 if(!receipt||receipt.paymentId!==paymentId)throw Error('Order fulfilled by another payment');
 return {status:'active',expiry:receipt.expiry};
}
exports.verifyPaymentOrder=onCall(options,async request=>{
 if(!request.auth)throw new HttpsError('unauthenticated','Sign in first.');
 const {orderId,paymentId,signature}=request.data||{};
 if(!orderIdValid(orderId)||!paymentIdValid(paymentId))throw new HttpsError('invalid-argument','Invalid payment details.');
 const record=(await orderRef(orderId).get()).val();
 if(!record||record.uid!==request.auth.uid)throw new HttpsError('permission-denied','Order not found for this account.');
 if(!verifyHmac(record.orderId+'|'+paymentId,signature,apiSecret.value()))throw new HttpsError('permission-denied','Invalid payment signature.');
 try{return await fulfill(record,paymentId);}catch(err){console.error('verifyPaymentOrder failed',err.message);throw new HttpsError('unavailable','Verification is pending. Please do not pay again.');}
});
// Use payment.captured webhook so payment completes even if the WebView closes.
exports.razorpayWebhook=onRequest({...options,secrets:[apiKey,apiSecret,hookSecret]},async(req,res)=>{
 if(req.method!=='POST')return res.status(405).send('Method not allowed');
 if(!Buffer.isBuffer(req.rawBody)||!verifyHmac(req.rawBody,req.get('x-razorpay-signature'),hookSecret.value()))return res.status(401).send('Invalid signature');
 if(req.body?.event!=='payment.captured')return res.status(200).send('Ignored');
 const payment=req.body?.payload?.payment?.entity;
 if(!orderIdValid(payment?.order_id)||!paymentIdValid(payment?.id))return res.status(400).send('Invalid event');
 try{
  const record=(await orderRef(payment.order_id).get()).val();
  // Older checkout orders or orders for other applications are not ours.
  if(!record)return res.status(200).send('Ignored');
  const result=await fulfill(record,payment.id);
  return result.status==='active'?res.status(200).send('OK'):res.status(503).send('Await capture confirmation');
 }catch(err){console.error('razorpayWebhook failed',err.message);return res.status(503).send('Retry');}
});
