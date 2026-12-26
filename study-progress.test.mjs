import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeRecord,nativeProgress,profSubject} from './study-progress.mjs';
test('native answers reuse letter and recompute correctness against corrected key',()=>{
 const r=nativeRecord({state:'correct',ans:'B'},1);assert.deepEqual(r,{ans:'B',correct:true,timestamp:1});assert.deepEqual(nativeProgress(r,'C'),{ans:'B',state:'wrong'});
});
test('read, left, theory self-assessment and reset preserve native shape',()=>{
 for(const state of ['read','left','correct','wrong'])assert.deepEqual(nativeProgress(nativeRecord({state},1)),{state});
 assert.equal(nativeRecord(null),null);assert.equal(nativeProgress(null),null);assert.throws(()=>nativeRecord({state:'unknown'}));
});
test('native Profs keys normalize aliases and edition',()=>{assert.equal(profSubject('ophthalmology','OPHTHAL'),'OPHTHAL');assert.equal(profSubject('pathology','PATHOLOGY_ED8'),'PATHOLOGY_ED8');assert.equal(profSubject('cfm','PSM'),'CFM');});
