'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const {istDayKey,validDay,validPage,mergeActivity,validRange}=require('./usage-core.cjs');
test('IST day boundary is respected',()=>{assert.equal(istDayKey(Date.parse('2026-12-31T18:30:00Z')),'2027-01-01');assert.equal(istDayKey(Date.parse('2026-12-31T18:29:59Z')),'2026-12-31');});
test('date and range validation rejects malformed or excessive ranges',()=>{assert.equal(validDay('2027-01-01'),true);assert.equal(validDay('2027-02-31'),false);assert.equal(validRange('2027-01-01','2027-01-30'),true);assert.equal(validRange('2027-01-01','2027-01-31'),false);});
test('page names are allowlisted and heartbeat history is bounded',()=>{assert.equal(validPage('qbank'),'qbank');assert.equal(validPage('../../users'),'other');const a=mergeActivity({},'qbank',1000000);const b=mergeActivity(a,'tests',1050000);assert.equal(b.firstSeen,1000000);assert.equal(b.lastSeen,1050000);assert.equal(b.page,'tests');assert.equal(b.sessions,1);assert.equal(b.activeMs,50000);assert.equal(b.hourly['05'],1);});
