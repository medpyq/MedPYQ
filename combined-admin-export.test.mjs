import test from 'node:test';
import assert from 'node:assert/strict';
import {canExportCombined,normalizeExportCommand,linkedExportGroups,buildExport} from './combined-admin-export.mjs';
import {ADMIN_EMAILS} from './roles.mjs';
const admin={uid:'admin',email:ADMIN_EMAILS[0],emailVerified:true};
const context={user:admin,admin:true,combined:true,owner:'admin',ready:true};
test('requires verified MedPYQ admin, active owner, combined mode and loaded data',()=>{
 assert.equal(canExportCombined(context),true);
 for(const patch of [{user:null},{user:{...admin,emailVerified:false}},{user:{...admin,email:'student@example.com'}},{owner:'other'},{ready:false},{combined:false},{admin:false}])assert.equal(canExportCombined({...context,...patch}),false);
});
test('command shortcuts are case insensitive',()=>{
 assert.equal(normalizeExportCommand('777PANKAJ'),'copy');assert.equal(normalizeExportCommand('777 Calm'),'json');assert.equal(normalizeExportCommand('777call'),'json');assert.equal(normalizeExportCommand('wrong'),null);
});
const theory={q:'DGT1',uid:'PROF_A',kind:'Theory',stem:'Theory stem',source:'prof:deoghar',year:'AIIMS Deoghar',explanation:'theory answer',privateNote:'never export',img:'https://example.com/x.webp'};
const mcq={q:'DGT1',uid:'PROF_B',kind:'MCQ',stem:'MCQ stem',options:['option A','option B'],ans_key:'B',source:'prof:delhi',year:'AIIMS Delhi',explanation:'MCQ explanation'};
const opts={subject:'medicine',stripHtml:s=>s};
test('filtered exports preserve mixed sources and collision-safe IDs, never copy answers or private fields',()=>{
 const {text,payload}=buildExport([{title:'Filtered',questions:[theory,mcq,theory]}],opts);
 assert.equal(payload.totalQuestions,2); assert.deepEqual(payload.qnaData.map(q=>q.uid),['PROF_A','PROF_B']);
 assert.equal(payload.qnaData[0].explanation,'theory answer');assert.equal(payload.qnaData[0].img,theory.img);
 assert.equal('privateNote' in payload.qnaData[0],false);assert.match(text,/PROF_A/);assert.match(text,/A\) option A/);assert.doesNotMatch(text,/theory answer|MCQ explanation|privateNote/);
 assert.throws(()=>buildExport([],opts),/No questions/);
});
test('linker exports preserve topic and ID order and omit explanations',()=>{
 const groups=linkedExportGroups('First: PROF_B, PROF_A, PROF_B\nSecond: PROF_A',id=>({PROF_A:theory,PROF_B:mcq})[id]);
 const {text,payload}=buildExport(groups,{...opts,linked:true});
 assert.deepEqual(payload.qnaData.map(q=>q.uid),['PROF_B','PROF_A']);assert.deepEqual(payload.topicGroups[0].qids,['PROF_B','PROF_A']);
 assert.ok(payload.qnaData.every(q=>!('explanation' in q)));assert.match(text,/=== FIRST ===/);
 assert.throws(()=>linkedExportGroups('Missing: UNKNOWN',()=>null),/UNKNOWN/);
});
