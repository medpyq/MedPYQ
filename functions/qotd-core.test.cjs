'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {DAY,EXAMS,dayKey,dayStart,poolFor,dailyRecord,fillDaily}=require('./qotd-core.cjs');
const q=(id)=>({q:id,stem:'Example?',options:['alpha','beta'],ans_key:'A',explanation:'Old',privateNote:'private'});
const now=Date.parse('2026-12-26T18:30:00Z');
test('IST dates, allowed fields, rotation and corrections',()=>{
 assert.equal(dayKey(now),'2026-12-27');
 const pool=poolFor([q('N1'),q('N2'),q('N1'),{q:'bad'}],'neet-pg',{N1:{ans_key:'B',optionText:'beta',explanation:'Updated'}});
 assert.equal(pool.length,2);assert.equal(pool[0].ans_key,'B');
 const first=dailyRecord('neet-pg','medicine',pool,dayKey(now));
 const second=dailyRecord('neet-pg','medicine',pool,dayKey(now+DAY),first.question.uid);
 assert.equal(first.startsAt,dayStart('2026-12-27'));assert.equal(first.expiresAt,second.startsAt);
 assert.notEqual(first.question.uid,second.question.uid);assert.ok(!('privateNote' in first.question));
});
test('ambiguous corrections never become public',()=>{assert.equal(poolFor([q('N1')],'neet-pg',{N1:{optionText:'missing'}}).length,0);});
test('fills all exams, preserves manual entries, skips repeat jobs and handles concurrent manual publish',async()=>{
 const data=new Map(), writes=[],manual={subject:'surgery',question:{uid:'manual'}};
 const today=dayKey(now),tomorrow=dayKey(now+DAY);
 for(const exam of EXAMS)data.set('question_banks/'+exam+'/medicine',[q(exam+'1'),q(exam+'2')]);
 data.set('public_qotd/neet-pg/'+today,manual);
 const concurrent='public_qotd/fmge/'+today;
 const db={ref:path=>({get:async()=>({val:()=>data.get(path)??null}),transaction:async fn=>{
  if(path===concurrent&&!data.has(path))data.set(path,manual);
  const next=fn(data.get(path)??null);
  if(next!==undefined){data.set(path,next);writes.push(path);}
  return {committed:next!==undefined,snapshot:{val:()=>data.get(path)}};
 }})};
 await fillDaily(db,now);
 assert.equal(writes.length,6);
 assert.equal(data.get('public_qotd/neet-pg/'+today),manual);assert.equal(data.get(concurrent),manual);
 for(const exam of EXAMS)assert.ok(data.has('public_qotd/'+exam+'/'+tomorrow));
 assert.ok(writes.every(p=>p.startsWith('public_qotd/')));
 await fillDaily(db,now);assert.equal(writes.length,6);
});
