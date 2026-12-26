import {test} from 'node:test';
import assert from 'node:assert/strict';
import core from './functions/profs-bridge-core.cjs';
const {bridgeIdentity,bridgeEmailKey,LEASE_MS}=core;
const now=1234567890, friend={uid:'friend-uid',token:{email:'friend@example.com',email_verified:true}};
const grant={email:'friend@example.com',enabled:true,expiresAt:now+LEASE_MS*3};
test('only verified Admin or active complimentary Plus receives dedicated read-only identity',()=>{
 assert.equal(bridgeIdentity(friend,null,now),null);
 assert.equal(bridgeIdentity(friend,{...grant,enabled:false},now),null);
 assert.equal(bridgeIdentity(friend,{...grant,expiresAt:now},now),null);
 assert.equal(bridgeIdentity(friend,{...grant,email:'other@example.com'},now),null);
 assert.equal(bridgeIdentity({...friend,token:{...friend.token,email_verified:false}},grant,now),null);
 assert.equal(bridgeIdentity({uid:'paid',token:{email:'paid@example.com',email_verified:true}},null,now),null);
 assert.equal(bridgeIdentity({uid:'admin',token:{email:'educateindiainstitute@gmail.com',email_verified:true}},null,now).expiresAt,now+LEASE_MS);
 assert.equal(bridgeIdentity({uid:'third',token:{email:'pankajmahto109@gmail.com',email_verified:true}},null,now).expiresAt,now+LEASE_MS);
 assert.match(bridgeIdentity(friend,grant,now).uid,/^medpyq_bridge_[a-f0-9]{64}$/);
 assert.notEqual(bridgeIdentity(friend,grant,now).uid,bridgeIdentity({...friend,uid:'different'},grant,now).uid);
});
test('renewal is server bounded and never extends past grant expiry',()=>{
 assert.equal(bridgeIdentity(friend,grant,now).expiresAt,now+LEASE_MS);
 assert.equal(bridgeIdentity(friend,{...grant,expiresAt:now+200},now).expiresAt,now+200);
 assert.equal(bridgeEmailKey('Friend@example.com'),'friend@example%2Ecom');
 assert.equal(bridgeEmailKey('friend%2E@example.com'),null);
});
