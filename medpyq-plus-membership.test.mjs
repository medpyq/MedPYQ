import test from 'node:test';
import assert from 'node:assert/strict';
import {istInput,parseIstInput,formatPlusExpiry,grantState,extendPlus,membershipPresentation} from './medpyq-plus-membership.mjs';
const now=Date.parse('2027-01-02T08:00:00Z'),future=now+86400000;
test('complimentary Plus displayed ahead of paid Pro with no required checkout',()=>{
 const m={plus:true,grant:{expiresAt:future},paid:false,pro:true};
 const p=membershipPresentation(m,now);assert.equal(p.tier,'plus');assert.equal(p.label,'MedPYQ Plus');assert.equal(p.actions.length,1);assert.equal(p.actions[0][0],'combined-study.html');
 const both=membershipPresentation({...m,paid:true,expiry:future},now);assert.equal(both.tier,'plus');assert.equal(both.actions.length,2);
 assert.equal(membershipPresentation({...m,grant:{expiresAt:now},paid:true,expiry:future},now).tier,'pro');
 assert.equal(membershipPresentation({...m,grant:{expiresAt:now}},now).tier,'free');
 assert.equal(membershipPresentation(null,now).tier,'pending');
});
test('IST expiry roundtrip, invalid date rejection, inclusive minute',()=>{
 assert.equal(parseIstInput('2027-01-02T23:59'),Date.parse('2027-01-02T23:59:59.999+05:30'));
 assert.equal(istInput(parseIstInput('2027-01-02T23:59')),'2027-01-02T23:59');
 assert.ok(Number.isNaN(parseIstInput('2027-02-30T12:00')));assert.match(formatPlusExpiry(future),/IST$/);
});
test('roster state and extensions from active expiry or current time',()=>{
 assert.equal(grantState({enabled:true,expiresAt:future},now),'expiring');
 assert.equal(grantState({enabled:true,expiresAt:now},now),'expired');
 assert.equal(grantState({enabled:false,expiresAt:future},now),'revoked');
 assert.equal(grantState({enabled:true,expiresAt:now+9*86400000},now),'active');
 assert.equal(extendPlus({enabled:true,expiresAt:future},7,'days',now),future+7*86400000);
 assert.equal(extendPlus({enabled:false,expiresAt:future},7,'days',now),now+7*86400000);
 const jan=parseIstInput('2027-01-31T23:59');assert.equal(istInput(extendPlus({enabled:true,expiresAt:jan},1,'months',now)),'2027-02-28T23:59');
});
