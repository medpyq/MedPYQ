import {test,before,after} from 'node:test';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {ref,get,set,update} from 'firebase/database';
let env;
const date=Date.now()+86400000;
const db=(uid,email,verified=true)=>env.authenticatedContext(uid,{email,email_verified:verified}).database();
const plusEmail='friend@example.com',plusKey='friend@example%2Ecom';
before(async()=>{
 env=await initializeTestEnvironment({projectId:'demo-medpyq',database:{rules:readFileSync(new URL('../database.rules.json',import.meta.url),'utf8')}});
 await env.clearDatabase();
 await env.withSecurityRulesDisabled(async context=>set(ref(context.database()),{
  users:{paid:{accessLevel:'pro',planExpiry:date},expired:{accessLevel:'pro',planExpiry:1},legacy:{subscription:{status:'active'}},free:{bookmarks:{F1:{id:'F1'}}}},
  plus_members:{[plusKey]:{email:plusEmail,name:'Friend',enabled:true,expiresAt:date,updatedBy:'admin',updatedAt:Date.now()},'expired@example%2Ecom':{email:'expired@example.com',name:'Expired',enabled:true,expiresAt:1,updatedBy:'admin',updatedAt:1}},
  question_banks:{fmge:{medicine:{F1:{q:'F1'}}}},
  question_edits:{medicine:{overrides:{F1:{ans_key:'A'}},undoStack:{one:'private'}}},
  admin_private:{secret:'fixture'},settings:{ai_config:{secret:'fixture'}},
  payment_orders:{order_fake:{uid:'paid'}},payment_requests:{order_fake:{uid:'paid',status:'pending',amount:2900}},comments:{fmge:{medicine:{F1:{}}}}
 }));
});
after(async()=>env?.cleanup());
test('free user cannot grant paid access at child or ancestor',async()=>{
 const client=db('free','free@example.com');
 for(const path of ['users/free/accessLevel','users/free/planExpiry','users/free/subscription/status','users/free/verifiedPayments/order_fake']){
  await assertFails(set(ref(client,path),path.endsWith('status')?'active':'pro'));
 }
 await assertFails(set(ref(client,'users/free'),{subscription:{status:'active'}}));
 await assertFails(update(ref(client),{'users/free/bookmarks/F2':true,'users/free/accessLevel':'pro'}));
 await assertSucceeds(set(ref(client,'users/free/bookmarks/F2'),true));
 await assertFails(get(ref(client,'users/paid')));
 await assertFails(get(ref(client,'question_banks')));
});
test('paid and complimentary Plus can read banks; status-only, expired, free and unverified friend cannot',async()=>{
 const clients=[db('paid','paid@example.com'),db('friend',plusEmail)];
 for(const client of clients)await assertSucceeds(get(ref(client,'question_banks/fmge')));
 for(const client of [db('expired','expired@example.com'),db('legacy','legacy@example.com'),db('friend',plusEmail,false),env.unauthenticatedContext().database()])await assertFails(get(ref(client,'question_banks/fmge')));
});
test('Plus has no administrative write, private reads, role management, payment ledger access',async()=>{
 const friend=db('friend',plusEmail);
 await assertSucceeds(get(ref(friend,'plus_members/'+plusKey)));
 await assertFails(get(ref(friend,'plus_members')));
 await assertFails(set(ref(friend,'plus_members/'+plusKey+'/expiresAt'),date+86400000));
 await assertFails(set(ref(friend,'question_banks/fmge/medicine/F1/ans_key'),'B'));
 await assertSucceeds(get(ref(friend,'question_edits/medicine/overrides')));
 await assertFails(get(ref(friend,'question_edits/medicine/undoStack')));
 for(const path of ['admin_private','settings/ai_config','payment_orders/order_fake','users/paid'])await assertFails(get(ref(friend,path)));
 await assertSucceeds(set(ref(friend,'users/friend/solved/fmge/medicine/F1'),true));
});
test('only verified admin can manage invitations and revoke without changing paid membership',async()=>{
 const admin=db('admin','educateindiainstitute@gmail.com');
 await assertFails(set(ref(db('unverified','educateindiainstitute@gmail.com',false),'plus_members/'+plusKey+'/enabled'),false));
 await assertSucceeds(update(ref(admin,'plus_members/'+plusKey),{enabled:false,updatedAt:Date.now(),updatedBy:'admin'}));
 await assertFails(get(ref(db('friend',plusEmail),'question_banks/fmge')));
 await assertSucceeds(get(ref(db('paid','paid@example.com'),'question_banks/fmge')));
 await assertSucceeds(update(ref(admin,'plus_members/'+plusKey),{enabled:true,updatedAt:Date.now(),updatedBy:'admin'}));
});

test('server-only payment requests cannot be created, approved, or edited by any client',async()=>{
 const paid=db('paid','paid@example.com'),admin=db('admin','educateindiainstitute@gmail.com'),other=db('free','free@example.com');
 await assertSucceeds(get(ref(paid,'payment_requests/order_fake')));
 await assertSucceeds(get(ref(admin,'payment_requests')));
 await assertFails(get(ref(other,'payment_requests/order_fake')));
 await assertFails(set(ref(paid,'payment_requests/order_fake/status'),'approved'));
 await assertFails(set(ref(admin,'payment_requests/order_fake/status'),'approved'));
 await assertFails(set(ref(admin,'users/paid/planExpiry'),date+86400000));
 await assertFails(set(ref(other,'payment_requests/order_new'),{uid:'free',status:'pending'}));
});

test('only registered users can read current QOTD and demo; guest and free premium reads denied',async()=>{
 const guest=env.unauthenticatedContext().database(), free=db('free','free@example.com'), admin=db('admin','educateindiainstitute@gmail.com');
 const now=Date.now();
 await env.withSecurityRulesDisabled(async context=>update(ref(context.database()),{
  'public_qotd/fmge/current':{startsAt:now-10000,expiresAt:now+60000,question:{q:'Today'}},
  'public_qotd/fmge/future':{startsAt:now+100000,expiresAt:now+200000,question:{q:'Future'}},
  'demo_catalog/fmge':{title:'Demo'},
  'demo_papers/fmge':{questions:{F1:{q:'Demo'}}}
 }));
 await assertFails(get(ref(guest,'public_qotd/fmge/current')));
 const anonymous=env.authenticatedContext('anonymous',{firebase:{sign_in_provider:'anonymous'}}).database();
 await assertFails(get(ref(anonymous,'public_qotd/fmge/current')));
 await assertSucceeds(get(ref(free,'public_qotd/fmge/current')));
 await assertFails(get(ref(free,'public_qotd/fmge/future')));
 await assertFails(get(ref(free,'public_qotd/fmge')));
 for(const path of ['public_qotd','public_qotd/fmge','public_qotd/fmge/future','demo_catalog/fmge','demo_papers/fmge','question_banks/fmge'])await assertFails(get(ref(guest,path)));
 await assertSucceeds(get(ref(free,'demo_papers/fmge')));
 await assertFails(get(ref(free,'demo_papers')));
 await assertFails(get(ref(free,'question_banks/fmge')));
 await assertFails(set(ref(free,'demo_papers/fmge'),{questions:[]}));
 await assertSucceeds(get(ref(admin,'public_qotd')));
});

test('shared Profs administrator may study but cannot edit MedPYQ, self-grant or access another account',async()=>{
 const client=db('profsAdmin','pankajmahto109@gmail.com');
 await assertSucceeds(get(ref(client,'question_banks/fmge/medicine')));
 await assertSucceeds(get(ref(client,'question_edits/medicine/overrides')));
 await assertFails(set(ref(client,'question_banks/fmge/medicine/F1/ans_key'),'B'));
 await assertFails(get(ref(client,'users/paid')));
 await assertFails(set(ref(client,'users/profsAdmin/accessLevel'),'pro'));
 await assertFails(get(ref(db('profsAdmin','pankajmahto109@gmail.com',false),'question_banks/fmge/medicine')));
});


test('onboarding completion is private to the registered account',async()=>{
 const free=db('free','free@example.com'),other=db('other','other@example.com'),guest=env.unauthenticatedContext().database();
 const p='users/free/preferences/onboardingV2',record={version:1,completed:true,completedAt:Date.now()};
 await assertSucceeds(set(ref(free,p),record));await assertSucceeds(get(ref(free,p)));
 await assertFails(get(ref(other,p)));await assertFails(set(ref(other,p),record));await assertFails(get(ref(guest,p)));
});

test('protected static papers: paid, verified Plus and both admin roles read only; other clients denied',async()=>{
 const path='protected_test_papers/neet-pg/neet-pg-2025-test';
 const record={file:'neet-pg-2025-test.json',count:1,payload:'[{"q":"fixture","options":["A"]}]'};
 await env.withSecurityRulesDisabled(async context=>set(ref(context.database(),path),record));
 const allowed=[db('paid','paid@example.com'),db('friend',plusEmail),db('admin','educateindiainstitute@gmail.com'),db('admin2','pankajkumarmahto1009@gmail.com'),db('profsAdmin','pankajmahto109@gmail.com')];
 const denied=[env.unauthenticatedContext().database(),db('free','free@example.com'),db('expired','expired@example.com'),db('legacy','legacy@example.com'),db('expiredPlus','expired@example.com'),db('friend',plusEmail,false),db('unverified','educateindiainstitute@gmail.com',false),db('profsAdmin','pankajmahto109@gmail.com',false)];
 for(const client of allowed){await assertSucceeds(get(ref(client,path)));await assertFails(set(ref(client,path),record));await assertFails(get(ref(client,'protected_test_papers')));}
 for(const client of denied){await assertFails(get(ref(client,path)));await assertFails(get(ref(client,path+'/payload')));await assertFails(set(ref(client,path),record));}
});

test('FMGE public catalog exposes only validated counts and remains administrator-writable',async()=>{
 const admin=db('admin','educateindiainstitute@gmail.com'),guest=env.unauthenticatedContext().database(),free=db('free','free@example.com');
 const papers=Object.fromEntries(['january-2026','july-2025','january-2025','july-2024','january-2024','july-2023','january-2023','july-2022'].flatMap(s=>[1,2].map(p=>['fmge-'+s+'-part-'+p,0])));
 const catalog={updatedAt:Date.now(),papers};
 await assertSucceeds(set(ref(admin,'public_fmge_catalog'),catalog));
 await assertSucceeds(get(ref(guest,'public_fmge_catalog')));
 await assertFails(get(ref(guest,'test_papers/fmge/fmge-january-2026-part-1')));
 await assertFails(set(ref(free,'public_fmge_catalog'),catalog));
 await assertFails(set(ref(admin,'public_fmge_catalog/papers/fmge-january-2026-part-1'),{question:'private'}));
 await assertFails(set(ref(admin,'public_fmge_catalog/papers/fmge-january-2026-part-1'),151));
 await assertFails(set(ref(admin,'public_fmge_catalog/papers/fmge-january-2026-part-1'),1.5));
 await assertFails(set(ref(admin,'public_fmge_catalog/questions'),{foo:'private'}));
});

test('Paper Studio catalog exposes metadata only; paper payload is entitlement-gated and server-written',async()=>{
 const id='studio-fmge-2027-january-part-1',path='studio_papers/'+id,publicPath='public_studio_catalog/'+id;
 const meta={id,exam:'fmge',year:2027,title:'FMGE January 2027 Part 1',count:1,time:150,year_paper:'2027 January'};
 const record={meta,questions:[{q:'F2401',uid:'F2401',stem:'private question',options:['A','B'],ans_key:'A'}]};
 await env.withSecurityRulesDisabled(async ctx=>update(ref(ctx.database()),{[path]:record,[publicPath]:meta,['studio_publication_audit/'+id]:{publishedBy:'admin'}}));
 const guest=env.unauthenticatedContext().database();
 const allowed=[db('paid','paid@example.com'),db('friend',plusEmail),db('admin','educateindiainstitute@gmail.com'),db('profsAdmin','pankajmahto109@gmail.com')];
 const denied=[guest,db('free','free@example.com'),db('expired','expired@example.com'),db('friend',plusEmail,false),db('unverified','educateindiainstitute@gmail.com',false)];
 for(const client of [...allowed,...denied]){
  const snap=await assertSucceeds(get(ref(client,publicPath)));
  if(snap.val()?.questions!==undefined)throw Error('Question leaked in catalog.');
  await assertFails(set(ref(client,publicPath),meta));
  await assertFails(set(ref(client,path),record));
  await assertFails(get(ref(client,'studio_papers')));
  await assertFails(get(ref(client,'studio_publication_audit/'+id)));
 }
 for(const client of allowed)await assertSucceeds(get(ref(client,path)));
 for(const client of denied){await assertFails(get(ref(client,path)));await assertFails(get(ref(client,path+'/questions/0/ans_key')));}
});

// Scheduled test data must only be accessed through the checked callable, including by admins.
test('combined scheduled test catalog, answers and attempts are server-only',async()=>{
 const paths=['combined_test_catalog/test-1','combined_test_definitions/test-1/questions/0/correctAnswer','combined_test_attempts/friend/test-1'];
 await env.withSecurityRulesDisabled(async ctx=>{for(const path of paths)await set(ref(ctx.database(),path),{fixture:true});});
 for(const client of [db('friend',plusEmail),db('admin','educateindiainstitute@gmail.com'),db('free','free@example.com'),env.unauthenticatedContext().database()])for(const path of paths){await assertFails(get(ref(client,path)));await assertFails(set(ref(client,path),{changed:true}));}
});
