import {canonicalQuestionId,questionRefId} from './fmge-ids.mjs';
function januaryId(q) {
  if(!q||q.year_paper!=='2026 January') return null;
  const id=canonicalQuestionId(q.q,'fmge',q.year_paper);
  return /^F[1-9]\d*$/.test(id)?id:null;
}
// Keep the two 150-question sessions separate; the subject-wise bank is unchanged.
export function januaryQuestions(bank, part = 1) {
  if (part !== 1 && part !== 2) throw new RangeError('Invalid January 2026 test part.');
  const first = part === 1 ? 1 : 151, last = part === 1 ? 150 : 300;
  const byId=new Map();
  for(const entries of Object.values(bank||{}))for(const q of Object.values(entries||{})){
    const id=januaryId(q);
    if(!id||typeof q.stem!=='string'||!Array.isArray(q.options)||q.options.length<2||
      !/^[A-F]$/.test(q.ans_key||'')||q.ans_key.charCodeAt(0)-65>=q.options.length)continue;
    const number = Number(id.slice(1));
    if (number < first || number > last) continue;
    if(!byId.has(id))byId.set(id,{...q,q:id,uid:questionRefId(q)});
  }
  return [...byId.values()].sort((a,b)=>Number(a.q.slice(1))-Number(b.q.slice(1)));
}
export function dedupeFmgePool(pool) {
  const ids=new Set();
  return pool.filter(q=>{
    const id=januaryId(q);
    if(!id)return true;
    if(ids.has(id))return false;
    ids.add(id);return true;
  });
}
