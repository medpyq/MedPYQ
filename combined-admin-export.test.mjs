import test from 'node:test';
import assert from 'node:assert/strict';
import {canExportCombined,normalizeExportCommand,linkedExportGroups,buildExport,printRecords,PRINT_CSS} from './combined-admin-export.mjs';
import {ADMIN_EMAILS} from './roles.mjs';
const admin={uid:'admin',email:ADMIN_EMAILS[0],emailVerified:true};
const context={user:admin,admin:true,combined:true,owner:'admin',ready:true};
test('requires verified MedPYQ admin, active owner, combined mode and loaded data',()=>{
 assert.equal(canExportCombined(context),true);
 for(const patch of [{user:null},{user:{...admin,emailVerified:false}},{user:{...admin,email:'student@example.com'}},{owner:'other'},{ready:false},{combined:false},{admin:false}])assert.equal(canExportCombined({...context,...patch}),false);
});
test('command shortcuts are case insensitive',()=>{
 assert.equal(normalizeExportCommand('777PANKAJ'),'copy');assert.equal(normalizeExportCommand('777 Calm'),'json');assert.equal(normalizeExportCommand('777call'),'json');assert.equal(normalizeExportCommand('777Print'),'print');assert.equal(normalizeExportCommand('777 PRINT'),'print');assert.equal(normalizeExportCommand('wrong'),null);
 assert.equal(normalizeExportCommand('Outline'),'copy');assert.equal(normalizeExportCommand('Structured'),'json');assert.equal(normalizeExportCommand('Study Sheet'),'print');assert.equal(normalizeExportCommand('study-sheet'),'print');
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
test('777Print is an explicit question-only projection, not the full JSON record',()=>{
 const input={...mcq,answer:'secret answer',ans_key:'B',explanation:'secret explanation',liveAnswer:'secret live answer',privateNote:'secret note',img:['https://example.com/figure.webp']};
 const records=printRecords([{questions:[input,theory,input]}]);
 assert.equal(records.length,2);assert.deepEqual(records[0].options,mcq.options);assert.deepEqual(records[1].options,[]);
 assert.equal(records[0].stem,mcq.stem);assert.equal(records[0].q,mcq.q);assert.deepEqual(records[0].images,input.img);
 assert.equal(records[1].images[0],theory.img);
 assert.deepEqual(Object.keys(records[0]).sort(),['q','uid','source','exam','stem','options','images'].sort());
 assert.doesNotMatch(JSON.stringify(records),/secret|theory answer|ans_key|explanation|privateNote/);
 assert.throws(()=>printRecords([{questions:[]}]),/No questions/);
});
test('777Print preserves linker order across topic groups, without duplicate questions',()=>{
 const groups=linkedExportGroups('First: PROF_B, PROF_A\nSecond: PROF_A',id=>({PROF_A:theory,PROF_B:mcq})[id]);
 assert.deepEqual(printRecords(groups).map(q=>q.uid),['PROF_B','PROF_A']);
});
test('print CSS specifies requested A4 duplex layout, typography and nonprinting controls',()=>{
 assert.match(PRINT_CSS,/@page\{size:A4 portrait;margin:6mm 5mm 20mm 13mm/);
 assert.match(PRINT_CSS,/@page :right\{margin-left:13mm;margin-right:5mm/);
 assert.match(PRINT_CSS,/@page :left\{margin-left:5mm;margin-right:13mm/);
 assert.match(PRINT_CSS,/@top-right\{content:counter\(page\)/);
 assert.match(PRINT_CSS,/column-count:2;column-gap:3.5mm;column-rule:/);
 assert.match(PRINT_CSS,/font-size:8.3pt;line-height:1.12/);
 assert.match(PRINT_CSS,/@media print\{[^\n]*\.print-controls\{display:none!important\}/);
});

test('study sheet images use compact aspect-preserving bounds',()=>{assert.match(PRINT_CSS,/img\{[^}]*width:auto;height:auto;max-width:min\(100%, 46mm\);max-height:36mm;object-fit:contain/);});
