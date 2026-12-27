import {questionRefId} from './fmge-ids.mjs';
import {mapLimit,shuffle} from './app-core.mjs';
import {dedupeFmgePool} from './fmge-live-test.mjs';
export const INDEX_KEY='__study_index';
export const VIEWER_KEY='__viewer_index';
const MAX_AGE=7*86400000;
const canonicalSubjects=['anatomy','physiology','biochemistry','pharmacology','microbiology','pathology','fmt','cfm','ent','ophthalmology','medicine','surgery','obg','paediatrics','orthopaedics','psychiatry','dermatology','anaesthesia','radiology'];
const safeKey=k=>typeof k==='string'&&k.length>0&&!/[.#$\[\]/\x00-\x1f\x7f]/.test(k);
const valid=q=>q&&typeof q.q==='string'&&typeof q.stem==='string'&&Array.isArray(q.options);
export function buildStudyIndex(bank,now=Date.now()){
 const subjects={};
 for(const [subject,rows] of Object.entries(bank||{})){
  if([INDEX_KEY,VIEWER_KEY].includes(subject)||!safeKey(subject)||!rows||typeof rows!=='object')continue;
  const entries=Object.entries(rows).filter(([key,q])=>safeKey(key)&&valid(q)).map(([key,q])=>({key,q:q.q,uid:questionRefId(q),...(typeof q.year_paper==='string'?{year_paper:q.year_paper}:{})}));
  subjects[subject]={entries,count:entries.length,version:1,builtAt:now};
 }
 for(const subject of canonicalSubjects)if(!Object.hasOwn(subjects,subject))subjects[subject]={count:0,version:1,builtAt:now};
 return subjects;
}
export function indexedExam(bank,now=Date.now()){return {...(bank||{}),[INDEX_KEY]:buildStudyIndex(bank,now),[VIEWER_KEY]:buildViewerIndex(bank,now),__content_revision:now};}
export function indexEntries(record,now=Date.now()){
 if(record?.version!==1||!Number.isFinite(record.builtAt)||record.builtAt>now+60000||now-record.builtAt>MAX_AGE)return null;
 const entries=Object.values(record.entries||{});
 if(record.count!==entries.length||entries.some(e=>!safeKey(e?.key)||typeof e.q!=='string'||typeof e.uid!=='string'))return null;
 return entries;
}
export async function indexedQuiz({exam,subjects,mode,count,solved,read,random=Math.random,now=Date.now()}){
 // A missing/expired index returns null, telling the caller to use the original complete-bank path.
 const groups=await mapLimit(subjects,4,async subject=>{const index=indexEntries(await read('question_banks/'+exam+'/'+INDEX_KEY+'/'+subject),now);return index&&index.map(e=>({...e,bankSubject:subject}));});
 if(groups.some(g=>g===null))return null;
 let pool=groups.flat().filter(q=>{const attempt=solved?.[q.bankSubject]?.[q.uid];return mode==='unattempted'?!attempt:mode==='incorrect'?attempt?.correct===false:true;});
 if(exam==='fmge')pool=dedupeFmgePool(pool);
 shuffle(pool,random);
 const selected=pool.slice(0,count);
 if(!selected.length||selected.length<count)return null; // Recheck a potentially incomplete index against the original source.
 const questions=await mapLimit(selected,6,async e=>{
  const q=await read('question_banks/'+exam+'/'+e.bankSubject+'/'+e.key);
  return valid(q)&&q.q===e.q&&questionRefId(q)===e.uid?{...q,uid:e.uid,bankSubject:e.bankSubject}:null;
 });
 return questions.every(Boolean)?questions:null;
}
export async function indexedRecall({exam,subject,ids,read,now=Date.now()}){
 const entries=indexEntries(await read('question_banks/'+exam+'/'+INDEX_KEY+'/'+subject),now);
 if(!entries)return null;
 const byId=new Map();for(const e of entries){byId.set(e.q,e);byId.set(e.uid,e);}
 const wanted=ids.map(id=>byId.get(id));if(wanted.some(e=>!e))return null;
 const records=await mapLimit([...new Map(wanted.map(e=>[e.key,e])).values()],6,async e=>{
  const q=await read('question_banks/'+exam+'/'+subject+'/'+e.key);
  return valid(q)&&q.q===e.q&&questionRefId(q)===e.uid?q:null;
 });
 return records.every(Boolean)?records:null;
}

const previewFields=['q','legacy_qid','stem','options','ans_key','subject','topic','exam','year_paper'];
export function buildViewerIndex(bank,now=Date.now()){
 const result={};for(const [subject,rows] of Object.entries(bank||{})){
  if([INDEX_KEY,VIEWER_KEY].includes(subject)||!safeKey(subject)||!rows||typeof rows!=='object')continue;
  const entries=Object.entries(rows).filter(([key,q])=>safeKey(key)&&valid(q)).map(([key,q])=>({key,uid:questionRefId(q),...Object.fromEntries(previewFields.filter(field=>q[field]!=null).map(field=>[field,q[field]]))}));
  if(entries.length)result[subject]={version:1,builtAt:now,count:entries.length,entries};
 }
 return result;
}
export function viewerPreview(record,now=Date.now()){
 if(record?.version!==1||!Number.isFinite(record.builtAt)||record.builtAt>now+60000||now-record.builtAt>MAX_AGE)return null;
 const entries=Object.values(record.entries||{});
 if(!entries.length||record.count!==entries.length||entries.some(q=>!safeKey(q.key)||!valid(q)||questionRefId(q)!==q.uid))return null;
 // Same order as the original subject snapshot; no explanations or full figure payloads yet.
 return entries.map(({key,...q})=>({...q,_bankKey:key,_preview:true}));
}
export async function hydratePreview(q,read){
 if(!q?._preview)return q;
 const record=await read(q._bankKey);
 if(!valid(record)||record.q!==q.q||questionRefId(record)!==q.uid)throw Error('Question index no longer matches the bank');
 return record;
}
