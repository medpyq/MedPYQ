'use strict';
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {getDatabase}=require('firebase-admin/database');
const {getAuth}=require('firebase-admin/auth');
const {bridgeIdentity,bridgeEmailKey}=require('./profs-bridge-core.cjs');
const {isPaymentAdmin}=require('./payment-core.cjs');
const C=require('./combined-tests-core.cjs');
const {createHash}=require('node:crypto');
const PUBLIC='combined_test_catalog',PRIVATE='combined_test_definitions',ATTEMPTS='combined_test_attempts';
const read=async r=>(await r.get()).val();
function error(code,message){throw new HttpsError(code,message);}
async function identity(request,db){
 if(!request.auth)error('unauthenticated','Sign in first.');
 const bearer=(request.rawRequest.get('Authorization')||'').match(/^Bearer ([^ ]+)$/)?.[1];
 let decoded;try{decoded=await getAuth().verifyIdToken(bearer,true);}catch{error('unauthenticated','Sign in again.');}
 if(decoded.uid!==request.auth.uid)error('unauthenticated','Sign in again.');
 const auth={uid:decoded.uid,token:decoded};const admin=isPaymentAdmin(auth);
 const key=bridgeEmailKey(decoded.email);if(!key)error('permission-denied','Verified email required.');
 const grant=admin?null:await read(db.ref('plus_members/'+key));
 if(!bridgeIdentity(auth,grant))error('permission-denied','Combined Study Admin or active Plus required.');
 return {uid:auth.uid,admin};
}
async function transaction(ref,mutate,requireExisting=false){let message=null;const tx=await ref.transaction(old=>{message=null;/* Initial local cache can be empty. A null no-op lets the server compare and retry with the actual record. */if(requireExisting&&old===null)return null;try{return mutate(old,Date.now());}catch(e){message=e.message;return undefined;}},undefined,false);if(!tx.committed)error('failed-precondition',message||'Concurrent update. Retry.');const value=tx.snapshot.val();if(requireExisting&&!value)error('failed-precondition','Start this test first.');return value;}
function publicAttempt(a){return {startedAt:a.startedAt,deadline:a.deadline,answers:a.answers||{},submittedAt:a.submittedAt||null,result:a.result||null,reasons:a.reasons||{}};}
exports.combinedTestApi=onCall({region:'us-central1',minInstances:0,maxInstances:3,memory:'256MiB',timeoutSeconds:45},async req=>{
 const db=getDatabase(),u=await identity(req,db),d=req.data||{},action=d.action,now=Date.now();
 if(action==='list'){
  const [catalog,attempts]=await Promise.all([read(db.ref(PUBLIC).orderByChild('startAt').limitToLast(300)),read(db.ref(ATTEMPTS+'/'+u.uid).limitToLast(300))]);
  const tests=Object.values(catalog||{}).map(m=>{const a=attempts?.[m.id];return {meta:m,status:C.status(m,a,now),attempt:a?{startedAt:a.startedAt,deadline:a.deadline,submittedAt:a.submittedAt||null,result:a.result||null}:null};}).sort((a,b)=>a.meta.startAt-b.meta.startAt);
  return {serverNow:now,admin:u.admin,tests};
 }
 if(['publish','reschedule'].includes(action)){
  if(!u.admin)error('permission-denied','Only administrators may schedule tests.');
  if(d.rights!==true)error('failed-precondition','Confirm you have permission to use these questions and images.');
  let raw=d.test;
  if(action==='reschedule'){
   if(!C.key(d.sourceId))error('invalid-argument','Invalid source test');
   const source=await read(db.ref(PRIVATE+'/'+d.sourceId));if(!source)error('not-found','Test not found.');
   if(Date.now()<source.meta.endAt)error('failed-precondition','Reschedule is available after the original window closes.');
   raw={...source.meta,testId:d.testId,title:d.title||source.meta.title,startAt:d.startAt,endAt:d.endAt,questions:source.questions.map(q=>({...q,optionExplanations:q.optionExplanations||undefined}))};
  }
  let record;try{record=C.validate(raw);}catch(e){error('invalid-argument',e.message);}
  if(record.meta.startAt<Date.now())error('failed-precondition','Choose a future start time.');
  const fingerprint=createHash('sha256').update(JSON.stringify(record)).digest('hex');
  const path=db.ref(PRIVATE+'/'+record.meta.id);
  await transaction(path,old=>{if(old){if(old.fingerprint===fingerprint)return old;throw Error('Test ID is already used. Published tests are immutable; use a new ID.');}return {...record,fingerprint,publishedAt:Date.now(),publishedBy:u.uid};});
  await db.ref(PUBLIC+'/'+record.meta.id).set(record.meta);
  return {meta:record.meta,serverNow:Date.now()};
 }
 if(!C.key(d.testId))error('invalid-argument','Invalid test ID.');
 const [meta,definition]=await Promise.all([read(db.ref(PUBLIC+'/'+d.testId)),read(db.ref(PRIVATE+'/'+d.testId))]);
 if(!meta||!definition)error('not-found','Test not found.');
 const questions=definition.questions;const attemptRef=db.ref(ATTEMPTS+'/'+u.uid+'/'+meta.id);
 let attempt;
 if(action==='start'){
  attempt=await transaction(attemptRef,(a,t)=>a?(t>=a.deadline?C.finish(meta,questions,a,t):a):C.newAttempt(meta,t));
 }else if(action==='load'){
  attempt=await read(attemptRef);if(!attempt)error('failed-precondition','Start this test first.');
  if(!attempt.submittedAt&&Date.now()>=attempt.deadline)attempt=await transaction(attemptRef,(a,t)=>C.finish(meta,questions,a,t),true);
 }else if(action==='answer'){
  attempt=await transaction(attemptRef,(a,t)=>{if(!a)throw Error('Start this test first');if(a.submittedAt||t>=a.deadline)return C.finish(meta,questions,a,t);return C.recordAnswer(a,questions.find(q=>q.id===d.questionId),d.change||{},t);},true);
 }else if(action==='submit'){
  attempt=await transaction(attemptRef,(a,t)=>{if(!a)throw Error('Start this test first');return C.finish(meta,questions,a,t);},true);
 }else if(action==='reason'){
  if(!questions.some(q=>q.id===d.questionId)||!(d.reason===null||C.REASONS.includes(d.reason)))error('invalid-argument','Invalid mistake reason.');
  attempt=await transaction(attemptRef,a=>{if(!a?.submittedAt)throw Error('Submit first');const reasons={...a.reasons};if(d.reason===null)delete reasons[d.questionId];else reasons[d.questionId]=d.reason;return {...a,reasons};},true);
 }else error('invalid-argument','Unknown test action.');
 // The answer key never leaves the server until this user's attempt is submitted.
 return {meta,serverNow:Date.now(),attempt:publicAttempt(attempt),questions:attempt.submittedAt?questions:C.publicQuestions(questions)};
});
