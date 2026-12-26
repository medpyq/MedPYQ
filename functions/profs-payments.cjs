'use strict';
// Hosts Profs payment endpoints on MedPYQ Blaze. Profs itself can remain Spark.
const {onRequest,HttpsError}=require('firebase-functions/v2/https');
const {defineSecret,defineString}=require('firebase-functions/params');
const {initializeApp}=require('firebase-admin/app');
const {getDatabase}=require('firebase-admin/database');
const {getAuth}=require('firebase-admin/auth');
const {randomBytes}=require('node:crypto');
const {planFor,verifyHmac,orderIdValid,paymentIdValid,checkCaptured,applyPayment,verifiedProfsIdentity}=require('./profs-payment-core.cjs');
const key=defineSecret('PROFS_RAZORPAY_KEY_ID'),secret=defineSecret('PROFS_RAZORPAY_KEY_SECRET'),webhook=defineSecret('PROFS_RAZORPAY_WEBHOOK_SECRET');
const runtime=defineString('PROFS_PAYMENTS_RUNTIME',{description:'Dedicated MedPYQ service account with scoped Profs database access'});
const options={region:'us-central1',minInstances:0,maxInstances:2,memory:'256MiB',timeoutSeconds:60,serviceAccount:runtime,secrets:[key,secret]};
const {targetConfig,allowedOrigin}=require('./profs-target.cjs');
let app;
function target(){
 app ||= initializeApp({...targetConfig(),databaseAuthVariableOverride:{uid:'medpyq_bridge_payment_service',token:{profsPaymentService:true}}},'profs-payment-target');
 return app;
}
const db=()=>getDatabase(target()),orderRef=id=>db().ref('profs_payment_orders/'+id),receiptRef=(uid,id)=>db().ref('users/'+uid+'/profs_verified_payments/'+id);
async function requireProfs(req){
 const header=req.get('authorization')||'',match=/^Bearer ([A-Za-z0-9_.-]+)$/.exec(header);
 if(!match||match[1].length>8192)throw new HttpsError('unauthenticated','Sign in with your Profs Prep account.');
 let decoded;try{decoded=await getAuth(target()).verifyIdToken(match[1]);}catch{throw new HttpsError('unauthenticated','Invalid or expired Profs session.');}
 const auth=verifiedProfsIdentity(decoded,targetConfig().projectId);
 if(!auth)throw new HttpsError('permission-denied','Native Profs account required.');
 return auth;
}
async function razorpay(path,body){
 const result=await fetch('https://api.razorpay.com/v1/'+path,{method:body?'POST':'GET',headers:{Authorization:'Basic '+Buffer.from(key.value()+':'+secret.value()).toString('base64'),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});
 if(!result.ok)throw Error('Payment gateway request failed: '+result.status);
 return result.json();
}
async function create(auth,data){
 const uid=auth.uid,planId=data?.planId,plan=planFor(planId),now=Date.now();
 if(!plan)throw new HttpsError('invalid-argument','Invalid plan.');
 const profile=(await db().ref('users/'+uid+'/profile').get()).val();
 const region=profile?(String(profile.country||'').toLowerCase()==='india'?'in_':'gl_'):'in_';
 if(!planId.startsWith(region))throw new HttpsError('failed-precondition','Your country and plan do not match. Reload checkout.');
 const rate=await db().ref('profs_order_limits/'+uid).transaction(last=>typeof last==='number'&&now-last<15000?undefined:now);
 if(!rate.committed)throw new HttpsError('resource-exhausted','Wait a few seconds before trying again.');
 const order=await razorpay('orders',{amount:plan.amount,currency:plan.currency,receipt:'profs_'+randomBytes(14).toString('hex')});
 if(!orderIdValid(order?.id)||order.amount!==plan.amount||order.currency!==plan.currency)throw Error('Unexpected order');
 await orderRef(order.id).set({uid,email:auth.token.email||'',orderId:order.id,planId,...plan,createdAt:now});
 return {orderId:order.id,keyId:key.value(),amount:plan.amount,currency:plan.currency};
}
async function fulfill(record,paymentId){
 const prior=(await receiptRef(record.uid,record.orderId).get()).val();
 if(prior){if(prior.paymentId!==paymentId)throw Error('Order already fulfilled with a different payment');return {status:'active',validUntil:prior.validUntil,paymentId};}
 const [order,payment]=await Promise.all([razorpay('orders/'+record.orderId),razorpay('payments/'+paymentId)]);
 if(!checkCaptured(record,order,payment,paymentId))return {status:'pending_verification'};
 const tx=await db().ref('users/'+record.uid).transaction(old=>applyPayment(old,record,paymentId,Date.now()));
 const receipt=tx.snapshot.child('profs_verified_payments/'+record.orderId).val();
 if(!tx.committed||receipt?.paymentId!==paymentId)throw Error('Subscription activation not confirmed');
 try{await orderRef(record.orderId).update({status:'active',paymentId,validUntil:receipt.validUntil,activatedAt:receipt.activatedAt});}catch(err){console.warn('Profs order summary unavailable',err.message);}
 return {status:'active',validUntil:receipt.validUntil,paymentId};
}
async function verify(auth,data){
 const {orderId,paymentId,signature}=data||{};
 if(!orderIdValid(orderId)||!paymentIdValid(paymentId))throw new HttpsError('invalid-argument','Invalid payment details.');
 const record=(await orderRef(orderId).get()).val();
 if(!record||record.uid!==auth.uid||!verifyHmac(record.orderId+'|'+paymentId,signature,secret.value()))throw new HttpsError('permission-denied','Payment verification failed.');
 return fulfill(record,paymentId);
}
async function status(auth,data){
 const uid=auth.uid,id=data?.orderId;
 if(!orderIdValid(id))throw new HttpsError('invalid-argument','Invalid order.');
 const record=(await orderRef(id).get()).val();
 if(!record||record.uid!==uid)throw new HttpsError('permission-denied','Order not found.');
 const receipt=(await receiptRef(uid,id).get()).val();
 if(receipt)return {status:'active',validUntil:receipt.validUntil,paymentId:receipt.paymentId};
 const now=Date.now(),rate=await db().ref('profs_status_limits/'+uid+'/'+id).transaction(last=>typeof last==='number'&&now-last<20000?undefined:now);
 if(!rate.committed)return {status:'pending_verification'};
 try{
  const order=await razorpay('orders/'+id);
  if(order.status!=='paid')return {status:'pending_verification'};
  const payments=await razorpay('orders/'+id+'/payments');
  const captured=payments.items?.find(p=>checkCaptured(record,order,p,p.id));
  return captured?await fulfill(record,captured.id):{status:'pending_verification'};
 }catch(err){console.warn('Profs payment recovery failed',err.message);return {status:'pending_verification'};}
}
const actions={create,verify,status};
const httpStatus={'unauthenticated':401,'permission-denied':403,'invalid-argument':400,'failed-precondition':409,'resource-exhausted':429};
exports.profsPaymentApi=onRequest({...options,cors:allowedOrigin},async(req,res)=>{
 res.set('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
 if(!req.is('application/json')||!req.body||typeof req.body!=='object'||!Object.hasOwn(actions,req.body.action))return res.status(400).json({error:'Invalid payment request'});
 try{
  const auth=await requireProfs(req);
  const data=await actions[req.body.action](auth,req.body.data);
  return res.status(200).json(data);
 }catch(err){
  if(err instanceof HttpsError)return res.status(httpStatus[err.code]||400).json({error:err.message});
  console.error('Profs payment operation failed',err.code||err.message);
  return res.status(503).json({error:'Payment service unavailable. If debited, do not pay again; check status.'});
 }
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
 }catch(err){console.error('Profs webhook retry',err.code||err.message);return res.status(503).send('Retry');}
});
