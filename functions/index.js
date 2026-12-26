'use strict';
const {onCall,onRequest,HttpsError}=require('firebase-functions/v2/https');
const {defineSecret}=require('firebase-functions/params');
const {initializeApp}=require('firebase-admin/app');
const {getDatabase}=require('firebase-admin/database');
const {getAuth}=require('firebase-admin/auth');
const {getMessaging}=require('firebase-admin/messaging');
const {randomBytes}=require('node:crypto');
const {planFor,verifyHmac,orderIdValid,paymentIdValid,checkCaptured,applyPayment,ADMIN_EMAILS,isPaymentAdmin,pendingRequest}=require('./payment-core.cjs');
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
const requestRef=id=>db.ref('payment_requests/'+id);
async function notifyAdmins(){
 const tokens=(await Promise.all(ADMIN_EMAILS.map(async email=>{
  try {
   const user=await getAuth().getUserByEmail(email);
   if(!user.emailVerified)return null;
   const token=(await db.ref('users/'+user.uid+'/fcmToken').get()).val();
   return typeof token==='string'&&token?token:null;
  }catch{return null;}
 }))).filter(Boolean);
 if(!tokens.length)return;
 try {
  await getMessaging().sendEachForMulticast({tokens:[...new Set(tokens)],data:{title:'MedPYQ payment approval',body:'A verified payment is awaiting your approval.',url:'admin-payments.html'}});
 }catch(err){console.warn('Payment notification failed',err.code||err.message);}
}
// This function NEVER activates a subscription. The signed, captured payment
// only creates an immutable request which an administrator separately reviews.
async function queuePayment(record,paymentId){
 const [order,payment]=await Promise.all([razorpay('orders/'+record.orderId),razorpay('payments/'+paymentId)]);
 if(!checkCaptured(record,order,payment))return {status:'capture_pending'};
 const now=Date.now(),target=requestRef(record.orderId);
 const tx=await target.transaction(current=>current?undefined:pendingRequest(record,paymentId,now));
 const saved=tx.committed?tx.snapshot.val():(await target.get()).val();
 if(!saved||saved.paymentId!==paymentId||saved.uid!==record.uid)throw Error('Unexpected payment request');
 if(tx.committed)await notifyAdmins(); // Queue persists even when push delivery fails.
 return {status:saved.status==='approved'?'approved':saved.status==='rejected'?'rejected':'pending_approval'};
}
exports.verifyPaymentOrder=onCall(options,async request=>{
 if(!request.auth)throw new HttpsError('unauthenticated','Sign in first.');
 const {orderId,paymentId,signature}=request.data||{};
 if(!orderIdValid(orderId)||!paymentIdValid(paymentId))throw new HttpsError('invalid-argument','Invalid payment details.');
 const record=(await orderRef(orderId).get()).val();
 if(!record||record.uid!==request.auth.uid)throw new HttpsError('permission-denied','Order not found for this account.');
 if(!verifyHmac(record.orderId+'|'+paymentId,signature,apiSecret.value()))throw new HttpsError('permission-denied','Invalid payment signature.');
 try{return await queuePayment(record,paymentId);}catch(err){console.error('verifyPaymentOrder failed',err.message);throw new HttpsError('unavailable','Verification is pending. Please do not pay again.');}
});
// Use payment.captured webhook so the approval request arrives even if the WebView closes.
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
  const result=await queuePayment(record,payment.id);
  return result.status!=='capture_pending'?res.status(200).send('OK'):res.status(503).send('Await capture confirmation');
 }catch(err){console.error('razorpayWebhook failed',err.message);return res.status(503).send('Retry');}
});

// Only a signed-in, email-verified administrator can initiate approval.
exports.reviewPaymentOrder=onCall({...options,timeoutSeconds:60},async request=>{
 if(!isPaymentAdmin(request.auth))throw new HttpsError('permission-denied','Administrator access required.');
 const {orderId,action}=request.data||{};
 if(!orderIdValid(orderId)||!['approve','reject'].includes(action))throw new HttpsError('invalid-argument','Invalid review.');
 const uid=request.auth.uid,ref=requestRef(orderId),now=Date.now();
 if(action==='reject'){
  if(request.data.confirm!==true)throw new HttpsError('failed-precondition','Confirm rejection first.');
  const tx=await ref.transaction(old=>old?.status==='pending'?{...old,status:'rejected',reviewedBy:uid,reviewedAt:now}:undefined);
  if(!tx.committed)throw new HttpsError('failed-precondition','Request is not pending.');
  return {status:'rejected'};
 }
 if(request.data.confirm!==true)throw new HttpsError('failed-precondition','Confirm approval first.');
 const operation=randomBytes(16).toString('hex');
 const lock=await ref.transaction(old=>{
  if(!old||!(old.status==='pending'||(old.status==='processing'&&old.processingUntil<now)))return;
  return {...old,status:'processing',processingUntil:now+120000,processingBy:uid,operation};
 });
 if(!lock.committed)throw new HttpsError('failed-precondition','Already reviewed or being processed. Refresh and check the request.');
 const pending=lock.snapshot.val();
 try{
  const record=(await orderRef(orderId).get()).val();
  if(!record||record.uid!==pending.uid||record.planId!==pending.planId)throw Error('Missing original order');
  // Verify the capture again at time of approval. A refunded payment cannot be approved.
  const [order,payment]=await Promise.all([razorpay('orders/'+orderId),razorpay('payments/'+pending.paymentId)]);
  if(!checkCaptured(record,order,payment))throw Error('Payment is no longer fully captured');
  const tx=await db.ref('users/'+record.uid).transaction(old=>applyPayment(old,record,pending.paymentId,Date.now()));
  const receipt=tx.snapshot.child('verifiedPayments/'+orderId).val();
  if(!tx.committed||!receipt||receipt.paymentId!==pending.paymentId)throw Error('Approval not completed');
  await ref.transaction(old=>old?.status==='processing'?{...old,status:'approved',reviewedBy:uid,reviewedAt:Date.now(),accessUntil:receipt.expiry,processingUntil:0}:undefined);
  return {status:'approved',expiry:receipt.expiry};
 }catch(err){
  console.error('Review failed',err.message);
  // Do not blindly reject or reset a possibly fulfilled request. After the short
  // lease expires an admin may retry; the user receipt prevents double extension.
  throw new HttpsError('unavailable','Approval could not be confirmed. Retry after two minutes; do not grant separately.');
 }
});

// Cross-project read-only identity. No Profs password, existing user account,
// private key, target-project database write permission or paid-status mutation.
const {defineString}=require('firebase-functions/params');
const {bridgeIdentity,bridgeEmailKey}=require('./profs-bridge-core.cjs');
const profSigner=defineString('PROFS_BRIDGE_SIGNER',{description:'Dedicated service account email in the Profs Prep Firebase project'});
const bridgeRuntime=defineString('PROFS_BRIDGE_RUNTIME',{description:'Dedicated MedPYQ function runtime service account email'});
const {targetConfig}=require('./profs-target.cjs');
let profApp;
exports.openProfsBridge=onCall({region:'us-central1',minInstances:0,maxInstances:2,memory:'256MiB',timeoutSeconds:20,serviceAccount:bridgeRuntime},async request=>{
 if(!request.auth||request.auth.token.email_verified!==true)throw new HttpsError('permission-denied','Verified MedPYQ Admin or Plus required.');
 try{
  const key=bridgeEmailKey(request.auth.token.email);
  if(!key)throw new HttpsError('permission-denied','Verified email required.');
  const grant=isPaymentAdmin(request.auth)?null:(await db.ref('plus_members/'+key).get()).val();
  const identity=bridgeIdentity(request.auth,grant);
  if(!identity)throw new HttpsError('permission-denied','Active Plus or Admin required.');
  const signer=profSigner.value();
  const {projectId}=targetConfig();
  if(!/^[a-z0-9-]+$/.test(signer.split('@')[0])||!signer.endsWith('@'+projectId+'.iam.gserviceaccount.com'))throw Error('Invalid Profs signer configuration');
  profApp ||= initializeApp({projectId,serviceAccountId:signer},'profs-bridge-signer');
  const token=await getAuth(profApp).createCustomToken(identity.uid,{medpyqBridge:true,bridgeUntil:identity.expiresAt});
  return {token,expiresAt:identity.expiresAt};
 }catch(err){
  if(err instanceof HttpsError)throw err;
  console.error('Profs bridge unavailable',err.code||err.message);
  throw new HttpsError('unavailable','Profs connection is not configured or temporarily unavailable.');
 }
});

// A separate runtime and secrets handle native Profs payments from the one Blaze project.
const profsPayments=require('./profs-payments.cjs');
exports.profsPaymentApi=profsPayments.profsPaymentApi;
exports.profsPaymentWebhook=profsPayments.profsPaymentWebhook;
