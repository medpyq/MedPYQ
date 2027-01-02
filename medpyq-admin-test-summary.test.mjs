import test from 'node:test';
import assert from 'node:assert/strict';
import {upcomingTests} from './medpyq-admin-test-summary.mjs';
test('returns only future tests sorted by server schedule, without answers',()=>{
 const meta=(title,startAt)=>({title,startAt});
 const result=upcomingTests([{meta:meta('later',300)},{meta:meta('past',99)},{meta:meta('next',101)},{meta:meta('now',100)},{meta:{title:'invalid',startAt:'200'}},null],100);
 assert.deepEqual(result,[meta('next',101),meta('later',300)]);
 assert.deepEqual(upcomingTests(null,100),[]);
});
