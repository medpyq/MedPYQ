import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadPlusGrant,isAdminUser,isSharedStudyAdmin} from './roles.mjs';
import bridge from './functions/profs-bridge-core.cjs';
test('Profs administrator has study entitlement, never MedPYQ editing role',async()=>{
 const user={email:'pankajmahto109@gmail.com',emailVerified:true};
 assert.equal(isAdminUser(user),false);assert.equal(isSharedStudyAdmin(user),true);
 assert.ok(await loadPlusGrant(user,()=>null));
 assert.ok(bridge.bridgeIdentity({uid:'native',token:{email:user.email,email_verified:true}},null));
 assert.equal(await loadPlusGrant({...user,emailVerified:false},()=>null),null);
});
test('ordinary verified and expired Plus accounts cannot open shared study',()=>{
 const auth={uid:'native',token:{email:'student@example.com',email_verified:true}};
 assert.equal(bridge.bridgeIdentity(auth,null,100),null);
 assert.equal(bridge.bridgeIdentity(auth,{enabled:true,email:'student@example.com',expiresAt:99},100),null);
 assert.ok(bridge.bridgeIdentity(auth,{enabled:true,email:'student@example.com',expiresAt:101},100));
});
test('selection and question deck are separate pages and use the same controller',()=>{
 const landing=readFileSync(new URL('./combined-study.html',import.meta.url),'utf8'),deck=readFileSync(new URL('./combined-qbank.html',import.meta.url),'utf8');
 assert.ok(landing.includes('class="selection-page"'));assert.ok(deck.includes('class="deck-page"'));
 assert.ok(landing.includes('combined-study-page.mjs'));assert.ok(deck.includes('combined-study-page.mjs'));
});
