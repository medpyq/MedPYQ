import {canonicalQuestionId,questionRefId} from './fmge-ids.mjs';

// Each session has an explicit paper label and global question-ID range.
export const FMGE_SESSIONS = Object.freeze([
  Object.freeze({key:'january-2026',year:'2026 January',title:'FMGE January 2026',offset:0}),
  Object.freeze({key:'july-2025',year:'2025 July',title:'FMGE July 2025',offset:300}),
  Object.freeze({key:'january-2025',year:'2025 January',title:'FMGE January 2025',offset:600}),
  Object.freeze({key:'july-2024',year:'2024 July',title:'FMGE July 2024',offset:900}),
  Object.freeze({key:'january-2024',year:'2024 January',title:'FMGE January 2024',offset:1200}),
  Object.freeze({key:'july-2023',year:'2023 July',title:'FMGE July 2023',offset:1500}),
  Object.freeze({key:'january-2023',year:'2023 January',title:'FMGE January 2023',offset:1800}),
  Object.freeze({key:'july-2022',year:'2022 July',title:'FMGE July 2022',offset:2100})
]);
function paperFor(q) {
  return FMGE_SESSIONS.find(p=>p.year===q?.year_paper);
}
function paperId(q,paper) {
  if (!q || q.year_paper!==paper.year) return null;
  const id=canonicalQuestionId(q.q,'fmge',q.year_paper);
  return /^F[1-9]\d*$/.test(id)?id:null;
}
export function fmgePaperQuestions(bank, session, part=1) {
  const paper=FMGE_SESSIONS.find(p=>p.key===session);
  if(!paper||(part!==1&&part!==2)) throw new RangeError('Invalid FMGE test session or part.');
  const first=paper.offset+(part===1?1:151), last=first+149;
  const byId=new Map();
  for(const [bankSubject,entries] of Object.entries(bank||{}))for(const q of Object.values(entries||{})){
    const id=paperId(q,paper);
    if(!id||typeof q.stem!=='string'||!Array.isArray(q.options)||q.options.length<2||
      !/^[A-F]$/.test(q.ans_key||'')||q.ans_key.charCodeAt(0)-65>=q.options.length)continue;
    const number=Number(id.slice(1));
    if(number<first||number>last)continue;
    if(!byId.has(id))byId.set(id,{...q,q:id,uid:questionRefId(q),bankSubject});
  }
  return [...byId.values()].sort((a,b)=>Number(a.q.slice(1))-Number(b.q.slice(1)));
}
// Backward-compatible entry point for previously cached January callers.
export function januaryQuestions(bank,part=1) {
  return fmgePaperQuestions(bank,'january-2026',part);
}
export function dedupeFmgePool(pool) {
  const ids=new Set();
  return pool.filter(q=>{
    const paper=paperFor(q);
    const id=paper?paperId(q,paper):canonicalQuestionId(q.q||q.uid,'fmge',q.year_paper);if(!id)return true;
    const key=(paper?.key||q.year_paper||'')+':'+id;
    if(ids.has(key))return false;
    ids.add(key);return true;
  });
}


export function dedupeQuestionPool(pool,exam){
 if(String(exam).toLowerCase()==='fmge')return dedupeFmgePool(pool);
 const seen=new Set();return pool.filter(q=>{const id=questionRefId(q);if(!id)return true;const key=(q.year_paper||'')+':'+id;if(seen.has(key))return false;seen.add(key);return true;});
}
