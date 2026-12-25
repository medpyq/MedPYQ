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
  payment_orders:{order_fake:{uid:'paid'}},comments:{fmge:{medicine:{F1:{}}}}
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
test('paid, legacy, and complimentary Plus can read banks, expired/free/unverified friend cannot',async()=>{
 const clients=[db('paid','paid@example.com'),db('legacy','legacy@example.com'),db('friend',plusEmail)];
 for(const client of clients)await assertSucceeds(get(ref(client,'question_banks/fmge')));
 for(const client of [db('expired','expired@example.com'),db('friend',plusEmail,false),env.unauthenticatedContext().database()])await assertFails(get(ref(client,'question_banks/fmge')));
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
 const admin=db('admin','pankajmahto109@gmail.com');
 await assertFails(set(ref(db('unverified','pankajmahto109@gmail.com',false),'plus_members/'+plusKey+'/enabled'),false));
 await assertSucceeds(update(ref(admin,'plus_members/'+plusKey),{enabled:false,updatedAt:Date.now(),updatedBy:'admin'}));
 await assertFails(get(ref(db('friend',plusEmail),'question_banks/fmge')));
 await assertSucceeds(get(ref(db('paid','paid@example.com'),'question_banks/fmge')));
 await assertSucceeds(update(ref(admin,'plus_members/'+plusKey),{enabled:true,updatedAt:Date.now(),updatedBy:'admin'}));
});
