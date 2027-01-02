'use strict';
const {onCall,onRequest,HttpsError}=require('firebase-functions/v2/https');
const {defineSecret}=require('firebase-functions/params');
const {initializeApp}=require('firebase-admin/app');
const {getDatabase}=require('firebase-admin/database');
const {getAuth}=require('firebase-admin/auth');
const {getMessaging}=require('firebase-admin/messaging');
const {randomBytes}=require('node:crypto');
const usageCore=require('./usage-core.cjs');
const {planFor,verifyHmac,orderIdValid,paymentIdValid,checkCaptured,applyPayment,ADMIN_EMAILS,isPaymentAdmin,pendingRequest,customerDetails,cleanText,lockReview,rejectReview,completeReview,releaseReview,orderMatchesRequest}=require('./payment-core.cjs');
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
 if(request.data?.quotedAmount!=null&&request.data.quotedAmount!==plan.amount)throw new HttpsError('failed-precondition','Price changed. Refresh your checkout.');
 let customer;try{customer=customerDetails(request.data?.customer);}catch(err){throw new HttpsError('invalid-argument',err.message);}
 if(customer&&(customer.country==='India')!==(plan.currency==='INR'))throw new HttpsError('invalid-argument','Country and plan do not match.');
 const uid=request.auth.uid,now=Date.now();
 const rate=await db.ref('payment_order_limits/'+uid).transaction(last=>typeof last==='number'&&now-last<10000?undefined:now);
 if(!rate.committed)throw new HttpsError('resource-exhausted','Wait a few seconds before trying again.');
 try{
  const order=await razorpay('orders',{amount:plan.amount,currency:plan.currency,receipt:'mp_'+randomBytes(15).toString('hex')});
  if(!orderIdValid(order?.id)||order.amount!==plan.amount||order.currency!==plan.currency)throw Error('Unexpected order data');
  await orderRef(order.id).set({uid,email:request.auth.token.email||"",orderId:order.id,planId,...plan,createdAt:now,accountName:cleanText(request.auth.token.name,120),...(customer?{customer}:{})});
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
 if(payment?.id!==paymentId||!checkCaptured(record,order,payment))return {status:'capture_pending'};
 const now=Date.now(),target=requestRef(record.orderId);
 const tx=await target.transaction(current=>{
  if(!current)return pendingRequest(record,paymentId,now,payment);
  // Repair only a missing binding from the matching original order, after capture was verified.
  if(current.uid==null&&current.paymentId===paymentId&&orderMatchesRequest(record,current))return {...current,uid:record.uid};
  return undefined;
 });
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
 if(!orderIdValid(orderId)||!['approve','reject','details'].includes(action))throw new HttpsError('invalid-argument','Invalid review.');
 const uid=request.auth.uid,ref=requestRef(orderId),now=Date.now();
 if(action==='details'){
  const saved=(await ref.get()).val();
  if(!saved||saved.orderId!==orderId||!paymentIdValid(saved.paymentId))throw new HttpsError('not-found','Payment request not found.');
  const original=(await orderRef(orderId).get()).val();
  if(!orderMatchesRequest(original,saved))throw new HttpsError('failed-precondition','Original order cannot be matched safely.');
  // Only return the original contact fields, never private progress or credentials.
  const [account,payment]=await Promise.all([
   getAuth().getUser(original.uid).catch(()=>null),
   razorpay('payments/'+saved.paymentId).catch(()=>null)
  ]);
  const customer={...(original.customer||{}),...(saved.customer||{})};
  const matched=payment?.id===saved.paymentId&&payment.order_id===orderId&&payment.amount===saved.amount&&payment.currency===saved.currency;
  return {customer:{
   fullName:cleanText(customer.fullName||account?.displayName,120),
   city:cleanText(customer.city,100),country:cleanText(customer.country,80),
   phone:cleanText(customer.phone||account?.phoneNumber,32),
   paymentContact:cleanText(customer.paymentContact||(matched?payment.contact:''),32)
  }};
 }
 if(request.data.confirm!==true)throw new HttpsError('failed-precondition','Confirm the review first.');
 const operation=randomBytes(16).toString('hex');
 // A cold transaction may initially see null. Return unchanged data in that
 // case and inspect the committed snapshot rather than aborting from cache.
 if(action==='reject'){
  const tx=await ref.transaction(old=>rejectReview(old,uid,operation,now));
  if(!tx.committed||tx.snapshot.val()?.operation!==operation||tx.snapshot.val()?.status!=='rejected')throw new HttpsError('failed-precondition','Request is not pending.');
  return {status:'rejected'};
 }
 const lock=await ref.transaction(old=>lockReview(old,uid,operation,now));
 const pending=lock.snapshot.val();
 if(pending?.status==='approved'&&Number.isFinite(pending.accessUntil))return {status:'approved',expiry:pending.accessUntil};
 if(!lock.committed||pending?.status!=='processing'||pending.operation!==operation)throw new HttpsError('failed-precondition','Payment is not pending or is being processed. Refresh and check the request.');
 let entitlementAttempted=false;
 const finalize=async (expiry,ownerUid)=>{
  const result=await ref.transaction(old=>completeReview(old,uid,operation,expiry,Date.now(),ownerUid));
  const latest=result.snapshot.val();
  if(latest?.status!=='approved'||latest.accessUntil!==expiry)throw Error('Approval receipt exists but queue update is pending');
  return {status:'approved',expiry};
 };
 let failure='Unable to verify payment with Razorpay. Retry shortly.';
 try{
  const record=(await orderRef(orderId).get()).val();
  if(!orderMatchesRequest(record,pending)){
   failure='Original payment order is missing or inconsistent. Review the Razorpay order before retrying.';throw Error('Missing or inconsistent original order');
  }
  const existing=(await db.ref('users/'+record.uid+'/verifiedPayments/'+orderId).get()).val();
  if(existing){
   entitlementAttempted=true;
   if(existing.paymentId!==pending.paymentId||!Number.isFinite(existing.expiry))throw Error('Existing payment receipt mismatch');
   return await finalize(existing.expiry,record.uid);
  }
  const [order,payment]=await Promise.all([razorpay('orders/'+orderId),razorpay('payments/'+pending.paymentId)]);
  if(payment?.id!==pending.paymentId||!checkCaptured(record,order,payment)){
   failure='Payment is not fully captured, is refunded, or does not match the original order. Check Razorpay before approval.';throw Error('Payment is no longer fully captured');
  }
  entitlementAttempted=true;
  const tx=await db.ref('users/'+record.uid).transaction(old=>applyPayment(old,record,pending.paymentId,Date.now()));
  const receipt=tx.snapshot.child('verifiedPayments/'+orderId).val();
  if(!tx.committed||!receipt||receipt.paymentId!==pending.paymentId||!Number.isFinite(receipt.expiry))throw Error('Approval not completed');
  return await finalize(receipt.expiry,record.uid);
 }catch(err){
  console.error('Review failed',err.message);
  // Before an entitlement write was attempted, it is safe to unlock.
  // Otherwise retain the lease and retry using the idempotency receipt.
  if(!entitlementAttempted){
   try{await ref.transaction(old=>releaseReview(old,operation,failure));}catch(e){console.warn('Review unlock failed',e.message);}
   throw new HttpsError('failed-precondition',failure);
  }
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

// Writes only original personal study progress; the bridge token remains read-only.
const studyRuntime=defineString('PROFS_STUDY_RUNTIME',{description:'Dedicated MedPYQ study synchronization service account'});
let studyApp;
const {safe:studyKey,validBank,bookmarkKey,questionFromBank,bookmarkPayload,nativeCollections,validStudyIds,nativeCollectionsForIds,readNativeQuestion}=require('./profs-study-core.cjs');
exports.syncProfsStudy=onCall({region:'us-central1',minInstances:0,maxInstances:2,memory:'256MiB',timeoutSeconds:30,serviceAccount:studyRuntime},async request=>{
 const email=request.auth?.token?.email,key=bridgeEmailKey(email);
 if(!key||request.auth.token.email_verified!==true)throw new HttpsError('permission-denied','Verified MedPYQ account required.');
 const admin=isPaymentAdmin(request.auth);
 const grant=admin?null:(await db.ref('plus_members/'+key).get()).val();
 if(!bridgeIdentity(request.auth,grant))throw new HttpsError('permission-denied','Active Plus or Admin required.');
 const d={...(request.data||{})},action=d.action;
 // Older clients submitted only the canonical native subject.
 if(action==='read'&&Array.isArray(d.banks))d.banks=d.banks.map(b=>b&&({...b,matchedKey:b.matchedKey??b.subject}));
 if(action==='mark')d.matchedKey??=d.subject;
 const config=targetConfig();
 studyApp ||= initializeApp({...config,databaseAuthVariableOverride:{uid:'medpyq_bridge_study_service',token:{profsStudyService:true}}},'profs-study-target');
 const target=getDatabase(studyApp);

 if(action==='edit'){
  if(!admin)throw new HttpsError('permission-denied','Administrator only.');
  if(!validBank(d)||!studyKey(d.id)||!studyKey(d.matchedKey,40)||typeof d.explanation!=='string'||d.explanation.length>150000)throw new HttpsError('invalid-argument','Invalid correction.');
  const {q}=await readNativeQuestion(async path=>(await target.ref(path).get()).val(),d,d.id,d.recordKey);
  if(!q)throw new HttpsError('not-found','Question not found in source bank.');
  const existing=(await target.ref('question_edits/'+d.college+'/'+d.subject+'/overrides/'+d.id.toUpperCase()).get()).val();
  const options=Array.isArray(existing?.options)?existing.options:Array.isArray(q.options)?q.options:[];
  if(options.length>=2&&(!/^[A-F]$/.test(d.ans||'')||d.ans.charCodeAt(0)-65>=options.length))throw new HttpsError('invalid-argument','Choose a valid correct option.');
  const override={explanation:d.explanation,updatedAt:Date.now(),...(options.length>=2?{ans_key:d.ans}:{})};
  const prefix=d.college+'/'+d.subject,patch={};
  for(const [field,value] of Object.entries(override))patch['question_edits/'+prefix+'/overrides/'+d.id.toUpperCase()+'/'+field]=value;
  patch['answers/'+prefix+'/'+d.id]={text:d.explanation,updatedAt:new Date().toISOString(),updatedBy:email};
  await target.ref().update(patch);return {status:'saved'};
 }
 if((await db.ref('users/'+request.auth.uid+'/combined_progress/linkedProfs').get()).val()!==true)
  throw new HttpsError('failed-precondition','Link your study accounts first.');
 // Native UID is resolved on the server. Neither clients nor synthetic accounts
 // can select another user's UID, even if they know the target database path.
 let native;
 try{native=await getAuth(studyApp).getUserByEmail(email);}catch(e){if(e.code==='auth/user-not-found')return {linked:false,reason:'native-missing'};throw e;}
 if(native.disabled||native.uid.startsWith('medpyq_bridge_')||native.email?.toLowerCase()!==email.toLowerCase())return {linked:false};
 if(!native.emailVerified)return {linked:false,reason:'native-unverified'};
 const owner='users/'+native.uid+'/',base=owner+'solved/';
 const getBank=async b=>(await target.ref('question_banks/'+b.college+'/'+b.matchedKey).get()).val();
 if(action==='read'){
  if(!Array.isArray(d.banks)||d.banks.length>30||!d.banks.every(b=>validBank(b)&&(b.ids===undefined||validStudyIds(b.ids))))throw new HttpsError('invalid-argument','Invalid bank selection.');
  if(!d.banks.length)return {linked:true,records:{},bookmarks:{},notes:{}};
  // A missing ancillary rules deployment must not prevent native solved-state restoration.
  const [bm,nt]=await Promise.all([target.ref(owner+'bookmarks').get().catch(()=>null),target.ref(owner+'notes').get().catch(()=>null)]);
  const entries=await Promise.all(d.banks.map(async b=>{
   const records=await target.ref(base+b.college+'/'+b.subject).get();
   const bookmarks=bm?.val()||{},notes=nt?.val()||{};
   let personal={bookmarks:{},notes:{}};
   if(Object.keys(bookmarks).length||Object.keys(notes).length){
    if(b.ids!==undefined){
     const collegeName=(await target.ref('question_banks/'+b.college+'/'+b.matchedKey+'/collegeName').get()).val();
     personal=nativeCollectionsForIds({collegeName},b,b.ids,bookmarks,notes);
    }else personal=nativeCollections(await getBank(b),b,bookmarks,notes);
   }
   return {key:b.college+'/'+b.subject,records:records.val()||{},...personal};
  }));
  return {linked:true,records:Object.fromEntries(entries.map(e=>[e.key,e.records])),bookmarks:Object.assign({},...entries.map(e=>e.bookmarks)),notes:Object.assign({},...entries.map(e=>e.notes))};
 }
 if(action==='mark'){
  if(!validBank(d)||!studyKey(d.id))throw new HttpsError('invalid-argument','Invalid question.');
  const r=target.ref(base+d.college+'/'+d.subject+'/'+d.id),v=d.value;
  if(v===null){await r.remove();return {linked:true,record:null};}
  if(!v||!['read','left','correct','wrong'].includes(v.state)|| (v.ans!=null&&!/^[A-F]$/.test(v.ans)))throw new HttpsError('invalid-argument','Invalid progress.');
  const record={timestamp:Date.now(),...(v.ans?{ans:v.ans,correct:v.state==='correct'}:{state:v.state})};
  if(v.state==='read'||v.state==='left'){const tx=await r.transaction(old=>old?.ans||['correct','wrong'].includes(old?.state)||v.state==='read'&&old?old:record);return {linked:true,record:tx.snapshot.val()};}
  await r.set(record);return {linked:true,record};
 }
 if(action==='bookmark'||action==='note'){
  if(!validBank(d)||!studyKey(d.id))throw new HttpsError('invalid-argument','Invalid question.');
  const {bank,q}=await readNativeQuestion(async path=>(await target.ref(path).get()).val(),d,d.id,d.recordKey);if(!q)throw new HttpsError('not-found','Question not found.');
  const key=bookmarkKey(bank,d,d.id);
  if(action==='bookmark'){
   if(typeof d.saved!=='boolean')throw new HttpsError('invalid-argument','Invalid bookmark.');
   const r=target.ref(owner+'bookmarks/'+key);
   if(d.saved){const payload=bookmarkPayload(bank,d,q);await r.transaction(old=>old||payload);}else await r.remove();
  }else {
   if(typeof d.text!=='string'||d.text.length>500)throw new HttpsError('invalid-argument','Invalid note.');
   const text=d.text.trim();await target.ref(owner+'notes/'+key).set(text?{text,updatedAt:Date.now()}:null);
  }
  return {linked:true};
 }
 throw new HttpsError('invalid-argument','Unknown study operation.');
});

// Native Profs homepage asks for entitlement only; no personal study data is returned.
// The Profs ID token is verified against the target project, not accepted as a Med token.
exports.sharedStudyAccess=onRequest({region:'us-central1',minInstances:0,maxInstances:2,memory:'256MiB',timeoutSeconds:20,serviceAccount:studyRuntime,cors:['https://mbbsprofsprep.github.io']},async(req,res)=>{
 res.set('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({eligible:false});
 try{
  const token=(req.get('Authorization')||'').match(/^Bearer ([^ ]+)$/)?.[1];
  if(!token)return res.status(401).json({eligible:false});
  studyApp ||= initializeApp({...targetConfig(),databaseAuthVariableOverride:{uid:'medpyq_bridge_study_service',token:{profsStudyService:true}}},'profs-study-target');
  const decoded=await getAuth(studyApp).verifyIdToken(token,true);
  const key=bridgeEmailKey(decoded.email);
  if(!key||decoded.email_verified!==true||decoded.uid.startsWith('medpyq_bridge_'))return res.json({eligible:false});
  const grant=(await db.ref('plus_members/'+key).get()).val();
  const eligible=!!bridgeIdentity({uid:decoded.uid,token:decoded},grant);
  return res.json({eligible});
 }catch(err){return res.status(403).json({eligible:false});}
});

// Automatic concept links: separate generated projections, no changes to manual links or user progress.
const teenPattiRuntime=defineString('TEEN_PATTI_RUNTIME',{description:'Dedicated Teen Patti registry writer service account'});
exports.refreshTeenPatti=require('./teen-patti-job.cjs').makeRefreshTeenPatti(teenPattiRuntime);

// Public QOTD snapshots: daily automatic fallback; no premium bank access changes.
exports.refreshPublicQotd=require('./qotd-job.cjs').refreshPublicQotd;

const marketingReports=require('./marketing-report.cjs');
exports.ingestMarketingReport=marketingReports.ingestMarketingReport;
exports.getMarketingReports=marketingReports.getMarketingReports;

// Answer Studio: GitHub credentials stay in Secret Manager, never in the browser.
// Verified admin identity and a real native source question are required for every image.
const answerAssets=require('./answer-studio-assets.cjs');
const medAssetsToken=defineSecret('MEDPYQ_ASSETS_TOKEN');
const profAssetsToken=defineSecret('PROFS_ASSETS_TOKEN');
exports.uploadAnswerAsset=onRequest({region:'us-central1',minInstances:0,maxInstances:2,memory:'256MiB',timeoutSeconds:60,serviceAccount:studyRuntime,secrets:[medAssetsToken,profAssetsToken],cors:['https://medpyq.com','https://www.medpyq.com','https://medpyq-elearning.web.app','https://medpyq-elearning.firebaseapp.com','https://medpyq.github.io','https://mbbsprofsprep.github.io']},async(req,res)=>{
 res.set('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'POST required.'});
 const bearer=(req.get('Authorization')||'').match(/^Bearer ([^ ]+)$/)?.[1];
 if(!bearer)return res.status(401).json({error:'Sign in first.'});
 let decoded,fromProf=false;
 try{decoded=await getAuth().verifyIdToken(bearer,true);}catch{
  try{studyApp ||= initializeApp({...targetConfig(),databaseAuthVariableOverride:{uid:'medpyq_bridge_study_service',token:{profsStudyService:true}}},'profs-study-target');decoded=await getAuth(studyApp).verifyIdToken(bearer,true);fromProf=true;}catch{return res.status(401).json({error:'Sign in again.'});}
 }
 const permitted=fromProf?decoded.email_verified===true&&['pankajmahto109@gmail.com','educateindiainstitute@gmail.com','pankajkumarmahto1009@gmail.com'].includes(decoded.email)&&!decoded.uid.startsWith('medpyq_bridge_'):isPaymentAdmin({token:decoded});
 if(!permitted)return res.status(403).json({error:'Verified admin access required.'});
 try{
  const d=req.body||{},q=answerAssets.identity(d);answerAssets.validateImage(d.content);
  let record;
  if(q.platform==='med'){
   record=answerAssets.findMedQuestion((await db.ref('question_banks/'+q.origin+'/'+q.subject).get()).val(),q.id);
   if(record)q.id=record.legacy_qid||record.q;
  }else{
   if(!validBank(d))throw Error('Invalid Profs source bank.');
   studyApp ||= initializeApp({...targetConfig(),databaseAuthVariableOverride:{uid:'medpyq_bridge_study_service',token:{profsStudyService:true}}},'profs-study-target');
   const target=getDatabase(studyApp);
   ({q:record}=await readNativeQuestion(async path=>(await target.ref(path).get()).val(),d,q.id,d.recordKey));
  }
  if(!record)return res.status(404).json({error:'Original question not found. No image uploaded.'});
  const plan=answerAssets.planAsset(q,d.chapter||record.chapter||record.topic,d.topic,d.replaceUrl);
  const result=await answerAssets.uploadAsset(plan,d.content,q.platform==='med'?medAssetsToken.value():profAssetsToken.value());
  return res.json(result);
 }catch(e){console.warn('Answer asset operation failed:',e.message);return res.status(400).json({error:e.message||'Image upload failed.'});}
});

// Paper Studio: separate admin-only operations; no private credentials in the browser.
const paperStudio=require('./paper-studio.cjs');
const studioAIKey=defineSecret('MEDPYQ_PAPER_AI_KEY');
async function verifiedPaperAdmin(request){
 if(!isPaymentAdmin(request.auth))throw new HttpsError('permission-denied','Verified administrator required.');
 const token=(request.rawRequest.get('Authorization')||'').match(/^Bearer ([^ ]+)$/)?.[1];
 let decoded;try{decoded=await getAuth().verifyIdToken(token,true);}catch{throw new HttpsError('unauthenticated','Sign in again.');}
 if(decoded.uid!==request.auth.uid||!isPaymentAdmin({token:decoded}))throw new HttpsError('permission-denied','Verified administrator required.');
}
const studioOptions={region:'us-central1',minInstances:0,maxInstances:2,memory:'512MiB',timeoutSeconds:120};
exports.scanStudioPage=onCall({...studioOptions,secrets:[studioAIKey]},async request=>{
 await verifiedPaperAdmin(request);
 try{return await paperStudio.scanPage(request.data||{},studioAIKey.value());}catch(e){throw new HttpsError('failed-precondition','Unable to scan page: '+e.message);}
});
exports.uploadStudioFigure=onCall({...studioOptions,secrets:[medAssetsToken]},async request=>{
 await verifiedPaperAdmin(request);
 try{return await paperStudio.uploadFigure(request.data||{},medAssetsToken.value());}catch(e){throw new HttpsError('failed-precondition','Unable to upload figure: '+e.message);}
});
exports.publishStudioPaper=onCall(studioOptions,async request=>{
 await verifiedPaperAdmin(request);
 const d=request.data||{};
 if(d.rights!==true)throw new HttpsError('failed-precondition','Redistribution confirmation required.');
 try{
 const meta=paperStudio.validateMeta(d.meta),bank=(await db.ref('question_banks/'+meta.exam).get()).val();
 const questions=paperStudio.selectPaper(meta,d.ids,bank);
 const record={meta,questions};
 const path=db.ref('studio_papers/'+meta.id);
 const tx=await path.transaction(current=>{
 if(current)return paperStudio.samePaper(current,record)?current:undefined;
 return record;
 });
 if(!tx.committed)throw Error('Paper identifier is already published with different contents. No replacement performed.');
 // Only metadata is public. A retry can finish publication if this write fails.
 await db.ref().update({['public_studio_catalog/'+meta.id]:meta,['studio_publication_audit/'+meta.id]:{publishedAt:Date.now(),publishedBy:request.auth.uid,count:meta.count}});
 return {id:meta.id,count:meta.count};
 }catch(e){throw new HttpsError('failed-precondition','Unable to publish test: '+e.message);}
});


// Admin usage dashboard: authenticated heartbeats only, with a bounded 30-day reporting window.
exports.recordUsageActivity=onCall({region:'us-central1',minInstances:0,maxInstances:2,memory:'256MiB',timeoutSeconds:15},async request=>{
 if(!request.auth)throw new HttpsError('unauthenticated','Sign in to record app activity.');
 const uid=request.auth.uid,page=usageCore.validPage(request.data?.page),now=Date.now(),day=usageCore.istDayKey(now);
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(uid))throw new HttpsError('invalid-argument','Invalid account.');
 const path='admin_usage/days/'+day+'/users/'+uid;
 try{
  const activity=await db.ref(path).transaction(old=>old?.lastSeen&&now-old.lastSeen<30000?undefined:usageCore.mergeActivity(old,page,now));
  return {recorded:activity.committed,reason:activity.committed?undefined:'rate_limited'};
 }catch(error){console.warn('Usage activity write failed',error.code||error.message);throw new HttpsError('unavailable','Activity could not be recorded.');}
});
exports.getAdminUsageDashboard=onCall({region:'us-central1',minInstances:0,maxInstances:2,memory:'512MiB',timeoutSeconds:30},async request=>{
 if(!isPaymentAdmin(request.auth))throw new HttpsError('permission-denied','Verified administrator access required.');
 const today=usageCore.istDayKey(),from=request.data?.from||today,to=request.data?.to||today;
 if(!usageCore.validRange(from,to))throw new HttpsError('invalid-argument','Choose a valid date range of up to 30 days.');
 const days=[];for(let t=Date.parse(from+'T00:00:00Z');t<=Date.parse(to+'T00:00:00Z');t+=86400000)days.push(new Date(t).toISOString().slice(0,10));
 const snapshots=await Promise.all(days.map(day=>db.ref('admin_usage/days/'+day+'/users').get()));
 const analytics=usageCore.summarizeDays(days,snapshots.map(s=>s.val()||{}));
 const examTotals=Object.fromEntries(usageCore.EXAMS.map(exam=>[exam,{attempts:0,correct:0}]));
 const combined=new Map(),hourly=Array(24).fill(0);
 snapshots.forEach(snapshot=>{
  const records=snapshot.val()||{};
  for(const [uid,record] of Object.entries(records)){
   if(!record||!Number.isFinite(record.lastSeen))continue;
   const old=combined.get(uid);
   const next={firstSeen:Math.min(old?.firstSeen??record.firstSeen??record.lastSeen,record.firstSeen??record.lastSeen),lastSeen:Math.max(old?.lastSeen??0,record.lastSeen),page:!old||record.lastSeen>=old.lastSeen?usageCore.validPage(record.page):old.page,sessions:(old?.sessions||0)+(Number.isSafeInteger(record.sessions)?record.sessions:0),activeMs:(old?.activeMs||0)+(Number.isSafeInteger(record.activeMs)?record.activeMs:0)};
   combined.set(uid,next);
   for(let h=0;h<24;h++)hourly[h]+=Number.isSafeInteger(record.hourly?.[String(h).padStart(2,'0')])?record.hourly[String(h).padStart(2,'0')]:0;
  }
 });
 const entries=[...combined.entries()].sort((a,b)=>b[1].lastSeen-a[1].lastSeen).slice(0,200),now=Date.now();
 const users=await Promise.all(entries.map(async([uid,record])=>{
  let account=null;try{account=await getAuth().getUser(uid);}catch{return null;}
  const email=String(account.email||''),emailKey=email.toLowerCase().replace(/\./g,'%2E');
  const [access,expiry,grant,...dailyReads]=await Promise.all([
   db.ref('users/'+uid+'/accessLevel').get(),db.ref('users/'+uid+'/planExpiry').get(),
   email?db.ref('plus_members/'+emailKey).get():Promise.resolve({val:()=>null}),
   ...usageCore.EXAMS.map(exam=>db.ref('users/'+uid+'/preferences/analysisTracking/'+exam+'/daily').get())
  ]);
  let attempts=0,correct=0;
  for(const [index,snap] of dailyReads.entries()){const daily=snap.val()||{},exam=examTotals[usageCore.EXAMS[index]];for(const day of days){const row=daily[day];if(row){const a=usageCore.safeCount(row.attempts),c=Math.min(usageCore.safeCount(row.correct),a);attempts+=a;correct+=c;exam.attempts+=a;exam.correct+=c;}}}
  const paid=access.val()==='pro'&&Number.isFinite(expiry.val())&&expiry.val()>now;
  const g=grant.val(),plus=g?.enabled===true&&g.email===email.toLowerCase()&&Number.isFinite(g.expiresAt)&&g.expiresAt>now;
  return {uid,name:account.displayName||email.split('@')[0]||'Student',email,account:plus?'Plus':paid?'Pro':'Free',firstSeen:record.firstSeen,lastSeen:record.lastSeen,page:record.page,attempts,correct,activeMinutes:Math.round((record.activeMs||0)/60000),createdAt:Date.parse(account.metadata.creationTime)||0};
 }));
 const list=users.filter(Boolean),attempts=list.reduce((n,u)=>n+u.attempts,0),correct=list.reduce((n,u)=>n+u.correct,0),active=[...combined.values()].filter(u=>now-u.lastSeen<=600000).length;
 const newRegistrations=list.filter(u=>u.createdAt&&usageCore.istDayKey(u.createdAt)>=from&&usageCore.istDayKey(u.createdAt)<=to).length;
 const daily=analytics.daily.map(day=>({...day,newActiveAccounts:list.filter(u=>u.createdAt&&usageCore.istDayKey(u.createdAt)===day.date).length}));
 return {from,to,summary:{users:combined.size,active,newRegistrations,attempts,correct,listedUsers:list.length},hourly,analytics:{daily,returningUsers:analytics.returningUsers,examTotals},users:list.map(({uid,...u})=>u)};
});

// Combined Study: independent scheduled assessments, server-side grading and answer privacy.
exports.combinedTestApi=require('./combined-tests.cjs').combinedTestApi;
