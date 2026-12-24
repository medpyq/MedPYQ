import assert from 'node:assert/strict';
import {januaryQuestions,dedupeFmgePool} from './fmge-live-test.mjs';
const q=(id,year='2026 January')=>({q:id,year_paper:year,stem:'Example question',options:['A','B','C','D'],ans_key:'A'});
const bank={anatomy:[q('F1'),q('F150'),q('F151'),q('F170'),q('F300'),q('F301'),q('F2','2025 January')],
medicine:{a:q('F151'),b:q('FMGE2026-JAN-Q150'),c:q('F1'),d:{...q('F152'),ans_key:'Z'}}};
assert.deepEqual(januaryQuestions(bank,1).map(x=>x.q),['F1','F150']);
assert.deepEqual(januaryQuestions(bank,2).map(x=>x.q),['F151','F170','F300']);
assert.deepEqual(januaryQuestions(bank).map(x=>x.q),['F1','F150']);
assert.deepEqual(januaryQuestions({},2),[]);
assert.throws(()=>januaryQuestions(bank,3),RangeError);
assert.equal(dedupeFmgePool([q('F150'),q('F151'),q('F151'),q('F300')]).length,3);
let all={surgery:Array.from({length:300},(_,i)=>q('F'+(i+1))),medicine:[q('F5'),q('F151')]};
assert.equal(januaryQuestions(all,1).length,150);
assert.equal(januaryQuestions(all,2).length,150);
console.log('FMGE Part 1 / Part 2 boundaries, duplicate IDs, year checks, empty sections, and full-paper counts passed.');
