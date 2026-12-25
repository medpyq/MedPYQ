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

// July uses the same global IDs with a separate offset; no January bleed-through.
const {fmgePaperQuestions}=await import('./fmge-live-test.mjs');
const july=(id)=>q(id,'2025 July');
const combined={anatomy:[...Array.from({length:300},(_,i)=>july('F'+(301+i))),...Array.from({length:300},(_,i)=>q('F'+(i+1)))],
medicine:[july('F301'),july('F450'),july('F451'),july('F600'),q('F301'),july('F300'),july('F601')]};
for(const part of [1,2]){
 const result=fmgePaperQuestions(combined,'july-2025',part);
 assert.equal(result.length,150);
 assert.equal(result[0].q,part===1?'F301':'F451');
 assert.equal(result.at(-1).q,part===1?'F450':'F600');
 assert.ok(result.every(x=>x.year_paper==='2025 July'));
 assert.equal(fmgePaperQuestions(combined,'january-2026',part).length,150);
}
assert.equal(fmgePaperQuestions({anatomy:[july('F301')]},'july-2025',2).length,0);
assert.equal(dedupeFmgePool([july('F301'),july('F301'),q('F301'),q('F301')]).length,2);
assert.throws(()=>fmgePaperQuestions(combined,'wrong',1),RangeError);
console.log('July Part 1 and 2: 150 unique questions each, exact boundaries, separate dates, January regression passed.');
