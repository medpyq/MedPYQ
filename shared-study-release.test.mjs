import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadPlusGrant,isAdminUser,isSharedStudyAdmin} from './roles.mjs';
import bridge from './functions/profs-bridge-core.cjs';
import core from './functions/profs-study-core.cjs';
import {selectionURL,selectionFromURL,viewerId} from './combined-selection.mjs';
import {normalizeProf,normalizePG} from './combined-study.mjs';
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
test('selection routes to the original viewer and preserves explicit filters',()=>{
 const p={subject:'medicine',sources:['neet-pg','prof:deoghar'],units:['Cardiology'],chapters:['Heart failure'],batches:['2022'],years:['NEET-PG · 2022'],status:'saved'};
 const url=selectionURL(p);
 assert.match(url,/^viewer\.html\?combined=1/);
 assert.deepEqual(selectionFromURL(new URL(url,'https://example.test').searchParams),{...p,query:''});
 assert.equal(selectionURL({...p,sources:['../users']}),'combined-study.html');
 assert.equal(selectionURL({...p,subject:'__proto__'}),'combined-study.html');
 const viewer=readFileSync(new URL('./viewer.html',import.meta.url),'utf8'),deck=readFileSync(new URL('./combined-qbank.html',import.meta.url),'utf8');
 assert.match(viewer,/function fetchCombined\(/);assert.match(viewer,/window\.UD_renderCard = function/);assert.match(deck,/selectionURL/);
});
test('native PG keys stay exact and same-ID Profs questions never collide',()=>{
 const pg=normalizePG([{q:'N1',stem:'Q',options:['A','B']}],'neet-pg','medicine',[])[0];
 const prof=col=>normalizeProf({qnaData:[{q:'N1',stem:'Q',options:['A','B']}]},col,'medicine','MEDICINE')[0];
 assert.equal(viewerId(pg),'N1');assert.notEqual(viewerId(prof('deoghar')),viewerId(prof('delhi')));assert.notEqual(viewerId(prof('deoghar')),viewerId(pg));
});
test('bookmark/note paths match native Profs key and preserve bank scope',()=>{
 const b={college:'deoghar',subject:'MEDICINE',matchedKey:'MEDICINE'},bank={collegeName:'AIIMS Deoghar',qnaData:[{q:'M1',stem:'Question',options:['A','B'],ans_key:'A'}]};
 const key=core.bookmarkKey(bank,b,'M1');assert.equal(key,'AIIMS_Deoghar_MEDICINE_M1');
 const p=core.bookmarkPayload(bank,b,bank.qnaData[0],123);assert.equal(p.collegeCode,'deoghar');assert.equal(p.current_step,1);
 const x=core.nativeCollections(bank,b,{[key]:p,'AIIMS_Delhi_MEDICINE_M1':p},{[key]:{text:'Private'},'other':{text:'Hidden'}});
 assert.deepEqual(Object.keys(x.bookmarks),['deoghar/MEDICINE/M1']);assert.equal(x.notes['deoghar/MEDICINE/M1'].text,'Private');
 assert.equal(core.validBank({...b,matchedKey:'SURGERY'}),false);assert.equal(core.validBank({...b,college:'../users'}),false);
 assert.equal(core.safe('__PROTO__'),false);
});
