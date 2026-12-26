import test from 'node:test';
import assert from 'node:assert/strict';
import {studyMembership,paidAccess,isAdminUser,plusEmailKey} from './roles.mjs';
const user={uid:'u',email:'Friend.User@example.com',emailVerified:true};
const expiry=Date.now()+86400000;
const read=values=>async path=>values[path]??null;
test('complimentary Plus requires verified exact email and future expiry; paid subscription not needed',async()=>{
 const path='plus_members/'+plusEmailKey(user.email);
 const values={[path]:{email:user.email.toLowerCase(),name:'Friend',enabled:true,expiresAt:expiry}};
 assert.deepEqual(await studyMembership(user,read(values)),{admin:false,pro:true,paid:false,plus:true,expiry:null,grant:values[path]});
 assert.equal((await studyMembership({...user,emailVerified:false},read(values))).pro,false);
 assert.equal((await studyMembership(user,read({[path]:{...values[path],enabled:false}}))).pro,false);
 assert.equal((await studyMembership(user,read({[path]:{...values[path],expiresAt:1}}))).pro,false);
});
test('actual paid fields remain supported; expired and unverified admin are not promoted',()=>{
 assert.equal(paidAccess({accessLevel:'pro',planExpiry:expiry}).active,true);
 assert.equal(paidAccess({status:'active'}).active,false);
 assert.equal(paidAccess({status:'active',planExpiry:1}).active,false);
 assert.equal(isAdminUser({email:'educateindiainstitute@gmail.com',emailVerified:false}),false);
 assert.equal(isAdminUser({email:'educateindiainstitute@gmail.com',emailVerified:true}),true);
});
