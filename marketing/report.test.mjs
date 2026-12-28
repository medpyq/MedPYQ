import test from 'node:test';
import assert from 'node:assert/strict';
import {closedPeriod,signReport,metricValues,summarizeChannel} from './report-core.mjs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{latestPeriod,verifySignature,validate,recommendations}=require('../functions/marketing-report-core.cjs');
const now=Date.parse('2027-01-30T05:15:00Z'),period={start:'2026-12-31',end:'2027-01-27'};
const key='a'.repeat(64);
const post=(date,views)=>({date,metrics:{views}});
const fixture=()=>({period,schedule:[{date:'2026-12-31',subject:'physiology',exam:'fmge'},{date:'2027-01-01',subject:'physiology',exam:'neet-pg'},{date:'2027-01-04',subject:'cfm',exam:'inicet'}],channels:{instagram:{status:'available',posts:[post('2026-12-31',400),post('2027-01-01',500),post('2027-01-04',100)],duplicates:0},facebook:{status:'not_configured',posts:[],duplicates:0},youtube:{status:'unavailable',posts:[],duplicates:0}},telegram:{status:'available',members:100},remaining:20});
test('28-day cycles have two full days lag and agree with backend time zone',()=>{
 assert.equal(closedPeriod('2027-01-29'),null);assert.deepEqual(closedPeriod('2027-01-30'),period);assert.deepEqual(latestPeriod(now),period);assert.deepEqual(closedPeriod('2027-02-27'),{start:'2027-01-28',end:'2027-02-24'});
});
test('signed raw request rejects modified payload stale timestamp missing key',()=>{
 const body=JSON.stringify(fixture()),ts=String(now),sig=signReport(body,key,ts);
 assert(verifySignature(Buffer.from(body),ts,sig,key,now));
 assert(!verifySignature(Buffer.from(body+' '),ts,sig,key,now));
 assert(!verifySignature(Buffer.from(body),ts,sig,key,now+300001));
 assert(!verifySignature(Buffer.from(body),ts,sig,'',now));
});
test('strict validation allows aggregate only, rejects unknown fields and dates',()=>{
 assert.deepEqual(validate(fixture(),now),fixture());
 assert.deepEqual(validate({period,check:true},now),{period,check:true});
 const bad=fixture();bad.channels.instagram.posts[0].metrics.email=1;assert.throws(()=>validate(bad,now));
 const badDate=fixture();badDate.schedule[0].date='2026-12-29';assert.throws(()=>validate(badDate,now));
 const duplicate=fixture();duplicate.channels.instagram.posts.push(duplicate.channels.instagram.posts[0]);assert.throws(()=>validate(duplicate,now));
});
test('report selects only exact matches; deduplicates; never invents missing data',()=>{
 const qs=fixture().schedule,make=(date,service)=>({text:date+' '+service});
 const nodes=[{text:'2026-12-31 instagram',metrics:[{type:'views',value:12},{type:'private',value:99}]},{text:'unrelated',metrics:[{type:'views',value:100}]}];
 assert.deepEqual(summarizeChannel(nodes,'instagram',qs,make),{status:'available',posts:[post('2026-12-31',12)],duplicates:0});
 assert.equal(summarizeChannel([...nodes,nodes[0]],'instagram',qs,make).posts.length,0);
 assert.deepEqual(metricValues([{type:'views',value:null},{type:'likes',value:0}]),{likes:0});
});
test('recommendations require repeated subject samples and comparable metrics',()=>{
 assert.equal(recommendations(fixture()).prioritized[0].subject,'physiology');
 const r=fixture();r.channels.instagram.status='partial';assert.equal(recommendations(r).prioritized.length,0);
});
