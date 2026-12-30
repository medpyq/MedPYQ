import {test,before,after} from 'node:test';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {ref,get,set,update} from 'firebase/database';
let env;
const future=Date.now()+600000,uid='medpyq_bridge_'+'a'.repeat(64);
const db=(id,claims={})=>env.authenticatedContext(id,claims).database();
before(async()=>{
 env=await initializeTestEnvironment({projectId:'demo-profs',database:{rules:readFileSync(new URL('../profs.database.rules.json',import.meta.url),'utf8')}});
 await env.clearDatabase();
 await env.withSecurityRulesDisabled(context=>set(ref(context.database()),{
  users:{native:{subscription:{status:'active'},profile:{name:'Student'}},free:{profile:{name:'Free'}}, expired:{subscription:{status:'active',validUntilMs:1}}, newpaid:{subscription:{status:'active',validUntilMs:future}}},
  bank_meta:{deoghar:{anatomy:{version:1}}},
  question_banks:{deoghar:{anatomy:{qnaData:{A1:{q:'Example'}}}}},
  answers:{deoghar:{anatomy:{A1:{text:'Answer',private:'fixture'}}}},
  settings:{ai_config:{secret:'fixture'}},admin_private:{secret:'fixture'},clinical_data:{one:{text:'fixture'}},cross_links:{one:true}
 }));
});
after(async()=>env?.cleanup());
test('Profs native user cannot self-activate subscription but keeps progress writes',async()=>{
 const native=db('free',{email:'student@example.com',email_verified:true});
 await assertFails(set(ref(native,'users/free/subscription/status'),'active'));
 await assertFails(set(ref(native,'users/free'),{profile:{name:'Free'},subscription:{status:'active'}}));
 await assertFails(update(ref(native),{'users/free/profile/name':'Another','users/free/subscription/status':'active'}));
 await assertSucceeds(set(ref(native,'users/free/profile/name'),'Another'));
 await assertFails(get(ref(native,'question_banks/deoghar/anatomy')));
 await assertSucceeds(get(ref(db('newpaid',{email:'paid@example.com',email_verified:true}),'question_banks/deoghar/anatomy')));
 await assertSucceeds(set(ref(db('admin',{email:'pankajmahto109@gmail.com',email_verified:true}),'users/free/subscription/status'),'active'));
});
test('bridge reads only scoped banks and text plus metadata; cannot edit shared or personal data',async()=>{
 const bridge=db(uid,{medpyqBridge:true,bridgeUntil:future});
 for(const path of ['bank_meta','question_banks/deoghar/anatomy','answers/deoghar/anatomy/A1/text'])await assertSucceeds(get(ref(bridge,path)));
 for(const path of ['question_banks','question_banks/deoghar','answers','answers/deoghar/anatomy/A1','answers/deoghar/anatomy/A1/private','admin_private','settings/ai_config','clinical_data','cross_links','users/native','users/'+uid])await assertFails(get(ref(bridge,path)));
 for(const path of ['question_banks/deoghar/anatomy/qnaData/A1/q','answers/deoghar/anatomy/A1/text','users/'+uid+'/subscription/status','users/'+uid+'/profile/name','reports/new'])await assertFails(set(ref(bridge,path),'blocked'));
});
test('expired and claimless bridge or unapproved normal account cannot read the bank',async()=>{
 for(const client of [db(uid,{medpyqBridge:true,bridgeUntil:Date.now()-1000}),db(uid,{}),db('ordinary',{medpyqBridge:true,bridgeUntil:future}),env.unauthenticatedContext().database()])await assertFails(get(ref(client,'question_banks/deoghar/anatomy')));
});

test('Profs users cannot write server-only order receipts or payment state; numeric expiry is enforced',async()=>{
 const native=db('free',{email:'student@example.com',email_verified:true});
 for(const path of ['users/free/profs_verified_payments/order_fake','profs_payment_orders/order_fake','profs_order_limits/free','profs_status_limits/free/order_fake'])await assertFails(set(ref(native,path),{paymentId:'pay_fake'}));
 await assertFails(update(ref(native),{'users/free/profile/name':'Changed','users/free/profs_verified_payments/order_fake':true}));
 await assertFails(get(ref(db('expired'),'question_banks/deoghar/anatomy')));
 await assertSucceeds(get(ref(db('newpaid'),'question_banks/deoghar/anatomy')));
});

test('shared MedPYQ payment runtime is scoped to individual users and payment records, not banks or settings',async()=>{
 const uid='medpyq_bridge_payment_service';
 const service=db(uid,{profsPaymentService:true});
 await assertSucceeds(get(ref(service,'users/native')));
 await assertSucceeds(update(ref(service,'users/native'),{'subscription/status':'active','profs_verified_payments/order_valid':{paymentId:'pay_valid'}}));
 await assertSucceeds(set(ref(service,'profs_payment_orders/order_valid'),{uid:'native',status:'active'}));
 await assertSucceeds(set(ref(service,'profs_order_limits/native'),future));
 for(const path of ['users','question_banks/deoghar/anatomy','answers/deoghar/anatomy/A1/text','admin_private','settings/ai_config','clinical_data','cross_links'])await assertFails(get(ref(service,path)));
 await assertFails(set(ref(service,'question_banks/deoghar/anatomy/qnaData/A1/q'),'blocked'));
 for(const impostor of [db(uid,{}),db('native',{profsPaymentService:true}),db('medpyq_bridge_abc',{medpyqBridge:true,bridgeUntil:future})]){
  await assertFails(set(ref(impostor,'profs_payment_orders/order_fake'),{status:'active'}));
  await assertFails(set(ref(impostor,'users/native/subscription/status'),'active'));
 }
});

test('study service can access only native study collections and cannot modify roles or payments',async()=>{
 const service=db('medpyq_bridge_study_service',{profsStudyService:true});
 for(const path of ['users/native/solved/deoghar/ANATOMY/A1','users/native/bookmarks/AIIMS_Deoghar_ANATOMY_A1','users/native/notes/AIIMS_Deoghar_ANATOMY_A1']){
  await assertSucceeds(set(ref(service,path),{state:'read'}));
  await assertSucceeds(get(ref(service,path)));
 }
 for(const path of ['users/native','users/native/profile','users/native/subscription','users/native/profs_verified_payments','users','admin_private','settings/ai_config']){
  await assertFails(get(ref(service,path)));await assertFails(set(ref(service,path),{forbidden:true}));
 }
 for(const fake of [db('native',{profsStudyService:true}),db('medpyq_bridge_study_service',{}),db('medpyq_bridge_fake',{medpyqBridge:true,bridgeUntil:future})]){
  await assertFails(get(ref(fake,'users/free/notes')));await assertFails(set(ref(fake,'users/free/bookmarks/A1'),true));
 }
});

// Fail closed for legacy and expired entitlements; keep previews and known public flags available.
test('security hardening denies premium answers, data, and corrections to free/expired/legacy users',async()=>{
 for(const uid of ['free','expired','native']){
  const d=db(uid);
  for(const path of ['question_banks/deoghar/anatomy','answers/deoghar/anatomy/A1/text','clinical_data/one','question_edits/deoghar/anatomy','cross_links/one'])await assertFails(get(ref(d,path)));
 }
 for(const path of ['question_banks/deoghar/anatomy','answers/deoghar/anatomy/A1/text','clinical_data/one','cross_links/one'])await assertSucceeds(get(ref(db('newpaid'),path)));
});
test('unknown settings remain private; known feature flags are public',async()=>{
 const adminDb=db('admin',{email:'pankajmahto109@gmail.com',email_verified:true});
 await assertSucceeds(set(ref(adminDb,'settings/internal_fixture'),{value:'private'}));
 await assertSucceeds(set(ref(adminDb,'settings/global/showNeuroRecall'),true));
 await assertFails(get(ref(db('free'),'settings/internal_fixture')));
 await assertSucceeds(get(ref(db('free'),'settings/global/showNeuroRecall')));
});
