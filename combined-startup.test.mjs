import test from 'node:test';
import assert from 'node:assert/strict';
import {checkStudyAccess,withDeadline} from './combined-startup.mjs';
import {isAdminUser} from './roles.mjs';
const admin={email:'educateindiainstitute@gmail.com',emailVerified:true},other={email:'student@example.com',emailVerified:true};
test('verified Admin enters without waiting for Plus or optional saved progress',async()=>{
 const r=await checkStudyAccess(admin,{isAdmin:isAdminUser,loadGrant:()=>{throw Error('must not be called');}});assert.equal(r.allowed,true);assert.equal(r.admin,true);
});
test('Plus must have a verified grant; failure does not grant access',async()=>{
 const check=loadGrant=>checkStudyAccess(other,{isAdmin:isAdminUser,loadGrant,timeoutMs:10});
 assert.equal((await check(async()=>null)).allowed,false);assert.equal((await check(async()=>({enabled:true}))).allowed,true);
 await assert.rejects(check(()=>new Promise(()=>{})),/timed out/);
});
test('optional requests time out and late results cannot resolve timed-out promise',async()=>{
 await assert.rejects(withDeadline(new Promise(resolve=>setTimeout(()=>resolve('late'),25)),5,'Progress'),/Progress timed out/);
 assert.equal(await withDeadline(Promise.resolve('ok'),20),'ok');
});
