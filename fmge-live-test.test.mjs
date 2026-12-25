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

// January 2025 occupies F601–F900 and cannot overlap earlier sessions.
const jan25=id=>q(id,'2025 January');
const three={...combined,physiology:Array.from({length:300},(_,i)=>jan25('F'+(601+i))),pathology:[jan25('F601'),jan25('F750'),jan25('F751'),jan25('F900'),jan25('F600'),jan25('F901'),july('F601')]};
for(const [session,offset] of [['january-2026',0],['july-2025',300],['january-2025',600]]){
 for(const part of [1,2]){
  const got=fmgePaperQuestions(three,session,part).map(x=>x.q);
  assert.deepEqual(got,Array.from({length:150},(_,i)=>'F'+(offset+(part-1)*150+i+1)));
 }
}
assert.equal(dedupeFmgePool([jan25('F601'),jan25('F601'),july('F601')]).length,2);
assert.equal(fmgePaperQuestions({anatomy:[jan25('F601')]},'january-2025',2).length,0);
console.log('All six test ranges pass; January 2025 has isolated ID ranges and duplicate filtering.');

// July 2024 has two separate global ranges, following January 2025.
const july24=id=>q(id,'2024 July');
const four={...three,cfm:Array.from({length:300},(_,i)=>july24('F'+(901+i))),surgery:[july24('F901'),july24('F1050'),july24('F1051'),july24('F1200'),july24('F900'),july24('F1201'),jan25('F901')]};
for(const [session,offset] of [['january-2026',0],['july-2025',300],['january-2025',600],['july-2024',900]]){
 for(const part of [1,2])assert.deepEqual(fmgePaperQuestions(four,session,part).map(x=>x.q),Array.from({length:150},(_,i)=>'F'+(offset+(part-1)*150+i+1)));
}
assert.equal(fmgePaperQuestions({cfm:[july24('F901')]},'july-2024',2).length,0);
assert.equal(dedupeFmgePool([july24('F901'),july24('F901'),jan25('F901')]).length,2);
console.log('All eight test ranges and previous sessions pass; July 2024 is isolated.');

// January 2024 Part 1 and 2 use distinct ranges F1201–F1350 and F1351–F1500.
const jan24=id=>q(id,'2024 January');
const five={...four,biochemistry:Array.from({length:300},(_,i)=>jan24('F'+(1201+i))),ent:[jan24('F1201'),jan24('F1350'),jan24('F1351'),jan24('F1500'),jan24('F1200'),jan24('F1501'),july24('F1201')]};
for(const [session,offset] of [['january-2026',0],['july-2025',300],['january-2025',600],['july-2024',900],['january-2024',1200]]){
 for(const part of [1,2])assert.deepEqual(fmgePaperQuestions(five,session,part).map(x=>x.q),Array.from({length:150},(_,i)=>'F'+(offset+(part-1)*150+i+1)));
}
assert.equal(fmgePaperQuestions({cfm:[jan24('F1201')]},'january-2024',2).length,0);
assert.equal(dedupeFmgePool([jan24('F1201'),jan24('F1201'),july24('F1201')]).length,2);
console.log('All ten ranges passed; January 2024 papers isolated.');


const july23=id=>q(id,'2023 July');
const six={...five,orthopaedics:Array.from({length:300},(_,i)=>july23('F'+(1501+i))),dermatology:[july23('F1501'),july23('F1650'),july23('F1651'),july23('F1800'),july23('F1500'),july23('F1801'),jan24('F1501')]};
for(const [session,offset] of [['january-2026',0],['july-2025',300],['january-2025',600],['july-2024',900],['january-2024',1200],['july-2023',1500]]) {
 for(const part of [1,2])assert.deepEqual(fmgePaperQuestions(six,session,part).map(x=>x.q),Array.from({length:150},(_,i)=>'F'+(offset+(part-1)*150+i+1)));
}
assert.equal(fmgePaperQuestions({cfm:[july23('F1501')]},'july-2023',2).length,0);
console.log('All twelve ranges pass; July 2023 papers isolated.');

const jan23=id=>q(id,'2023 January');
const seven={...six,anaesthesia:Array.from({length:300},(_,i)=>jan23('F'+(1801+i))),ent:[jan23('F1801'),jan23('F1950'),jan23('F1951'),jan23('F2100'),jan23('F1800'),jan23('F2101'),july23('F1801')]};
for(const [session,offset] of [['january-2026',0],['july-2025',300],['january-2025',600],['july-2024',900],['january-2024',1200],['july-2023',1500],['january-2023',1800]]) {
 for(const part of [1,2])assert.deepEqual(fmgePaperQuestions(seven,session,part).map(x=>x.q),Array.from({length:150},(_,i)=>'F'+(offset+(part-1)*150+i+1)));
}
assert.equal(fmgePaperQuestions({cfm:[jan23('F1801')]},'january-2023',2).length,0);
console.log('All fourteen ranges passed; January 2023 papers isolated.');

const july22=id=>q(id,'2022 July');
const eight={...seven,july2022:Array.from({length:300},(_,i)=>july22('F'+(2101+i))),pathology:[july22('F2101'),july22('F2250'),july22('F2251'),july22('F2400'),july22('F2100'),july22('F2401'),jan23('F2101')]};
const {FMGE_SESSIONS}=await import('./fmge-live-test.mjs');
for(const {key,offset} of FMGE_SESSIONS) for(const part of [1,2]) assert.deepEqual(fmgePaperQuestions(eight,key,part).map(x=>x.q),Array.from({length:150},(_,i)=>'F'+(offset+(part-1)*150+i+1)));
assert.equal(fmgePaperQuestions({cfm:[july22('F2101')]},'july-2022',2).length,0);
console.log('All sixteen test ranges passed; July 2022 papers isolated.');
