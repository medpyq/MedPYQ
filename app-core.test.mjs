import test from 'node:test';
import assert from 'node:assert/strict';
import {fmgeTestId,storageKey,remainingSeconds,validExam,recordsForExam,sameQuestionOrder,restoreAnswers,mapLimit,shuffle,escapeHTML} from './app-core.mjs';
import {FMGE_SESSIONS,fmgePaperQuestions} from './fmge-live-test.mjs';

test('paper identities are distinct across all sixteen papers and storage is account-specific',()=>{
 const ids=FMGE_SESSIONS.flatMap(p=>[1,2].map(part=>fmgeTestId(p.key,part)));
 assert.equal(new Set(ids).size,16);
 assert.notEqual(storageKey('uid1',ids[0]),storageKey('uid2',ids[0]));
 assert.notEqual(storageKey('uid1',ids[0]),storageKey('uid1',ids[1]));
});
test('history includes imported FMGE, custom and legacy static mocks only for selected exam',()=>{
 const history={old:{testFile:'fmge-old.json',timestamp:1},other:{exam:'neet-pg',timestamp:5},
  paper:{testFile:fmgeTestId('july-2025',2),exam:'fmge',timestamp:3},
  custom:{exam:'fmge',kind:'custom',timestamp:4}};
 assert.deepEqual(recordsForExam(history,[{file:'fmge-old.json',exam:'FMGE'}],'FMGE').map(r=>r.id),['custom','paper','old']);
 assert.deepEqual(recordsForExam(history,[],'NEET-PG').map(r=>r.id),['other']);
 assert.deepEqual(recordsForExam(null,[],'FMGE'),[]);
});
test('absolute deadline handles background delay and elapsed timers',()=>{
 assert.equal(remainingSeconds(10000,0),10);
 assert.equal(remainingSeconds(10000,7501),3);
 assert.equal(remainingSeconds(10000,15000),0);
});
test('answer replay normalizes missing and invalid Firebase entries and verifies identity/order',()=>{
 const questions=[{uid:'F1',options:['a','b']},{uid:'F2',options:['a','b']},{uid:'F3',options:['a','b']}];
 assert.deepEqual(restoreAnswers({0:{ans:'B',status:'ans'},2:{ans:'F',status:'bad'}},questions),{0:{ans:'B',status:'ans'},1:{ans:null,status:'notvis'},2:{ans:null,status:'notvis'}});
 assert.equal(sameQuestionOrder(['F1','F2','F3'],questions),true);
 assert.equal(sameQuestionOrder(['F2','F1','F3'],questions),false);
 assert.equal(sameQuestionOrder(['F1'],questions),false);
});
test('all FMGE sessions select correct ranges and remove duplicate multi-tagged questions',()=>{
 for(const paper of FMGE_SESSIONS) {
  const qs=Object.fromEntries(Array.from({length:300},(_,i)=>[i,{q:'F'+(paper.offset+i+1),year_paper:paper.year,stem:'Fixture',options:['a','b'],ans_key:'A'}]));
  const bank={medicine:qs,surgery:{duplicate:qs[0]}};
  for(const part of [1,2]) {
   const result=fmgePaperQuestions(bank,paper.key,part);
   assert.equal(result.length,150);
   assert.equal(result[0].q,'F'+(paper.offset+(part===1?1:151)));
  }
 }
});
test('bounded worker pool preserves order and caps simultaneous reads',async()=>{
 let active=0,max=0;
 const result=await mapLimit([1,2,3,4,5,6],3,async i=>{
  active++;max=Math.max(max,active);await new Promise(r=>setTimeout(r,5));active--;return i*2;
 });
 assert.deepEqual(result,[2,4,6,8,10,12]);assert.equal(max,3);
});
test('shuffle preserves every candidate; input validation and display escaping',()=>{
 const input=[1,2,3,4];assert.deepEqual([...shuffle(input,()=>0)].sort(),[1,2,3,4]);
 assert.equal(validExam('fmge'),true);assert.equal(validExam('unknown'),false);
 assert.equal(escapeHTML('<b>"&</b>'), '&lt;b&gt;&quot;&amp;&lt;/b&gt;');
});
