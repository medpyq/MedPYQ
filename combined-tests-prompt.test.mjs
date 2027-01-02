import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {chapterIndex,blueprint,relevantHistory,makePrompt,compareBlueprint,parseTestJson,detectedMetadata,draftIssues} from './combined-tests-prompt.mjs';
const require=createRequire(import.meta.url),C=require('./functions/combined-tests-core.cjs');
const pg=JSON.parse(fs.readFileSync(new URL('./combined-curriculum.json',import.meta.url))),prof=JSON.parse(fs.readFileSync(new URL('./profs-curriculum.json',import.meta.url)));
const labels=Object.fromEntries(C.SUBJECTS.map(s=>[s,s]));
const index=chapterIndex(labels,pg,prof);
test('all 19 public subject indexes have real stable canonical chapter IDs and safe labels',()=>{
 assert.equal(index.length,19);for(const s of index){assert.ok(s.chapters.length>0,s.subject);assert.equal(new Set(s.chapters.map(r=>r.chapterId)).size,s.chapters.length);assert.equal(new Set(s.chapters.map(r=>r.topic)).size,s.chapters.length);assert.ok(s.chapters.every(r=>r.topic.length<=160));}
 assert.deepEqual(index,chapterIndex(labels,pg,prof));
});
const selected=[...index.find(s=>s.subject==='surgery').chapters.slice(0,3),...index.find(s=>s.subject==='medicine').chapters.slice(0,1)];
const rows=blueprint(selected,20),settings={testId:'test-001',title:'Concept mastery',startAt:'2027-01-10T10:00:00+05:30',endAt:'2027-01-10T12:00:00+05:30',durationMinutes:60,marking:{correct:4,incorrect:-1,unattempted:0},totalQuestions:20};
test('balanced allocation across subjects, chapters, manual weights and impossible plans',()=>{
 assert.equal(rows.reduce((n,r)=>n+r.count,0),20);assert.equal(rows.filter(r=>r.subject==='medicine').reduce((n,r)=>n+r.count,0),10);
 assert.throws(()=>blueprint(selected,3));assert.throws(()=>blueprint(selected,20,{[selected[0].chapterId]:20}));
 assert.deepEqual(blueprint(selected,20,Object.fromEntries(rows.map(r=>[r.chapterId,r.count]))),rows);
});
test('prompt exact metadata roundtrips server validator, requires source/rights and protects answer privacy',()=>{
 const prompt=makePrompt({index,rows,settings,images:3,focus:'Avoid common mistakes'});
 const meta=JSON.parse(prompt.split('EXACT TEST METADATA: ')[1].split('\n\nQUESTION SHAPE ONLY')[0]);
 const q=rows.flatMap(r=>Array.from({length:r.count},(_,i)=>({id:r.chapterId+'_'+i,subject:r.subject,topic:r.topic,stem:'Synthetic original fixture',options:['one','two','three','four'],correctAnswer:'A',explanation:'Fixture explanation',optionExplanations:['why','why not','why not','why not'],difficulty:'moderate',conceptId:r.chapterId+'-concept'})));
 const valid=C.validate({...meta,questions:q});assert.equal(valid.meta.count,20);assert.equal(meta.imageTarget,3);assert.equal(meta.generationPlan.length,rows.length);
 assert.match(prompt,/Never invent references/);assert.match(prompt,/verified direct HTTPS/);assert.match(prompt,/ALL SUBJECT INDEX/);
 assert.equal(compareBlueprint(q,rows,0).warnings.length,0);assert.equal(compareBlueprint(q,rows,3).warnings.length,0);assert.match(compareBlueprint(q,rows,3).imageWarning,/0\/3/);
 const invalid=q.map(v=>({...v}));invalid[0].subject='pathology';assert.ok(compareBlueprint(invalid,rows,0).warnings.some(w=>w.includes('Out-of-blueprint')));
 assert.throws(()=>makePrompt({index,rows,settings,images:21}));
});
test('personal history contains relevant aggregate only, no test identifiers or question answers',()=>{
 const hist=relevantHistory([{meta:{subjects:['surgery'],title:'private title',id:'private-id'},attempt:{result:{topicStats:{t:{label:rows[0].topic,correct:1,incorrect:2}},confidenceStats:{sure:{incorrect:1}},changed:1},answers:{private:'response'}}}],rows);
 assert.equal(hist.length,1);assert.doesNotMatch(JSON.stringify(hist),/private title|private-id|response/);
});

test('pasted fenced JSON and text-only test roundtrip; bad fields are identified',()=>{
 const q={id:'question1',subject:'surgery',topic:rows[0].topic,stem:'Synthetic fixture',options:['first','second'],correctAnswer:'A',explanation:'Fixture explanation'};
 const data={...settings,subjects:['surgery'],topics:[q.topic],questions:[q],totalQuestions:1,imageTarget:10};
 const {raw,questions}=parseTestJson('\uFEFF'+'\x60\x60\x60json\n'+JSON.stringify(data)+'\n\x60\x60\x60');
 assert.deepEqual(raw,data);assert.deepEqual(detectedMetadata(questions,questions).subjects,['surgery']);
 assert.deepEqual(detectedMetadata(raw,questions).topics,[q.topic]);
 assert.deepEqual(draftIssues(data,C.SUBJECTS,{now:0}),[]);assert.equal(C.validate(data).meta.count,1);
 const broken={...data,questions:[{...q,correctAnswer:'F',explanation:''}]};
 assert.ok(draftIssues(broken,C.SUBJECTS,{now:0}).some(v=>v.includes('Question 1')&&v.includes('correctAnswer')));
 assert.throws(()=>parseTestJson('not json'));
});
