import assert from 'node:assert/strict';
import {makePlan,validateImport,normalizeSubject,stable} from './import-core.mjs';
const q={q:'F1',stem:'Example original practice question',img:'',ans_key:'A',options:['One','Two','Three','Four'],subject:'12. Hand',exam:'FMGE',year_paper:'Jan 2026',explanation:'<ul><li>Example educational explanation.</li></ul>'};
const validate=p=>validateImport(p,'fmge','anatomy',x=>x,{anatomy:['12. Hand']});
let x=validate([q]);assert.equal(x.count,1);
let snapshot={anatomy:{init:0},physiology:{init:0}};let before=stable(snapshot);
let p=makePlan(snapshot,x.groups);assert.equal(p.changes.length,1);assert.equal(p.next.anatomy[0].q,'F1');assert.equal(stable(snapshot),before);assert.deepEqual(p.next.physiology,{init:0});
let again=makePlan(p.next,x.groups);assert.equal(again.changes.length,0);assert.equal(again.skips.length,1);
assert.throws(()=>makePlan(p.next,{anatomy:[{...q,ans_key:'B'}]}),/conflict/);
assert.throws(()=>makePlan(p.next,{surgery:[{...q,ans_key:'B'}]}),/conflict/);
assert.equal(makePlan(p.next,{surgery:[{...q,subject:'General'}]}).changes.length,1);
assert.throws(()=>validate([q,q]),/duplicated/);
assert.throws(()=>validate([{...q,ans_key:'Z'}]),/invalid answer/);
assert.throws(()=>validate([{...q,img:'javascript:alert(1)'}]),/HTTPS/);
assert.throws(()=>validate([{...q,subject:'Unrecognized'}]),/chapter/);
assert.throws(()=>validate([{...q,q:'IN1'}]),/prefix/);
assert.throws(()=>makePlan({anatomy:[q,q]},x.groups),/duplicate/);
assert.equal(normalizeSubject('pediatrics'),'paediatrics');
let withHole={anatomy:{'0':{...q,q:'F2'},'8':{...q,q:'F3'}}};assert.equal(makePlan(withHole,x.groups).next.anatomy[9].q,'F1');
console.log('All importer core assertions passed.');

// Multiple subjects, multiple chapters, one logical ID, metadata-only updates.
const {uniqueQuestions,replaceDraftQuestion}=await import('./import-core.mjs');
const multiCatalog={anatomy:['12. Hand','11. Forearm'],surgery:['Hand trauma','Nerve injuries']};
const checkMulti=payload=>validateImport(payload,'fmge','anatomy',x=>x,multiCatalog);
let multi=checkMulti({subjects:{anatomy:[{...q,subject:['12. Hand','11. Forearm','12. Hand']}],surgery:[{...q,subject:['Hand trauma','Nerve injuries']}]}});
assert.equal(multi.unique,1);assert.equal(multi.count,2);
assert.deepEqual(uniqueQuestions(multi.groups)[0].assignments,{anatomy:['12. Hand','11. Forearm'],surgery:['Hand trauma','Nerve injuries']});
const fromDraft=replaceDraftQuestion({anatomy:[q,{...q,q:'F2'}]},'F1',{stem:'Edited question'},{anatomy:['12. Hand','11. Forearm'],surgery:['Hand trauma','Nerve injuries']});
assert.equal(fromDraft.anatomy[0].q,'F1');assert.equal(fromDraft.anatomy[1].q,'F2');assert.equal(fromDraft.surgery[0].stem,'Edited question');
assert.equal(checkMulti({subjects:fromDraft}).unique,2);
assert.throws(()=>replaceDraftQuestion(multi.groups,'F1',{},{}),/at least one/);
const original={anatomy:[{...q,legacyField:'preserved'}],physiology:{init:0}};
let tagged=makePlan(original,multi.groups);assert.equal(tagged.changes.length,1);assert.equal(tagged.tagUpdates.length,1);assert.deepEqual(tagged.next.anatomy[0].subject,['12. Hand','11. Forearm']);assert.equal(tagged.next.anatomy[0].legacyField,'preserved');assert.equal(original.anatomy[0].subject,'12. Hand');assert.deepEqual(tagged.next.physiology,original.physiology);
let repeated=makePlan(tagged.next,multi.groups);assert.equal(repeated.changes.length,0);assert.equal(repeated.tagUpdates.length,0);assert.equal(repeated.skips.length,2);
let subset=makePlan(tagged.next,{anatomy:[q]});assert.equal(subset.tagUpdates.length,0);assert.deepEqual(subset.next.anatomy[0].subject,['12. Hand','11. Forearm']);
assert.throws(()=>makePlan(tagged.next,{anatomy:[{...q,stem:'conflicting'}]}),/conflict/);
assert.throws(()=>makePlan({anatomy:[q],surgery:[{...q,ans_key:'B'}]},multi.groups),/conflict/);
assert.throws(()=>checkMulti({subjects:{anatomy:[{...q,subject:'Hand trauma'}]}}),/chapter/);
console.log('Multi-subject, multi-chapter and append-only metadata assertions passed.');

const {commitReviewedImport}=await import('./import-core.mjs');
const reviewed={anatomy:{init:0},physiology:{init:0}};
let active=false, stopped=0;
const subscribe=(value)=>{active=true;queueMicrotask(()=>value(reviewed));return ()=>{active=false;stopped++};};
const r=await commitReviewedImport({original:reviewed,groups:x.groups,approved:()=>true,subscribe,transact:async update=>{
  // Simulate SDK's null cache unless a value listener has populated it.
  const next=update(active?reviewed:null);
  assert.equal(next.anatomy[0].q,'F1');
  assert.deepEqual(next.physiology,reviewed.physiology);
  return {committed:true};
}});
assert.equal(r.committed,true);assert.equal(stopped,1);
await assert.rejects(commitReviewedImport({original:reviewed,groups:x.groups,approved:()=>true,subscribe,transact:async update=>{
  assert.equal(update(reviewed).anatomy[0].q,'F1');
  // Server rejected stale hash and SDK retries with a concurrent edit.
  assert.equal(update({...reviewed,medicine:{init:0}}),undefined);
  return {committed:false};
}}),/snapshot differs/);
assert.equal(stopped,2);
await assert.rejects(commitReviewedImport({original:reviewed,groups:x.groups,approved:()=>true,subscribe:(value)=>{value(null);return ()=>{}},transact:()=>{throw Error('must not attempt')} }),/Database changed/);
await assert.rejects(commitReviewedImport({original:reviewed,groups:x.groups,approved:()=>false,subscribe,transact:()=>{throw Error('must not attempt')}}),/session changed/);
assert.equal(stopped,3);
let emptyResult=await commitReviewedImport({original:null,groups:x.groups,approved:()=>true,subscribe:value=>{value(null);return ()=>{}},transact:async update=>({committed:!!update(null)})});
assert.equal(emptyResult.committed,true);
console.log('Transaction cache warm-up, concurrent edit rejection, auth change and empty database checks passed.');
