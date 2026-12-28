// Shared validation for the deliberately public promotional export only.
export const EXAM_NAMES=Object.freeze({'neet-pg':'NEET-PG',inicet:'INI-CET',fmge:'FMGE','upsc-cms':'UPSC CMS'});
export const dateIST=(now=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
export const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
export const norm=x=>String(x??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const plain=(s,max)=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=max&&!/[<>\x00-\x1f\x7f]/.test(s);
export const validPublicExplanation=(draft,original)=>plain(draft,200)&&norm(draft)!==norm(original);
export const paperLabel=p=>EXAM_NAMES[p.exam]+' · '+p.paper;
const only=(o,keys)=>o&&typeof o==='object'&&Object.keys(o).every(k=>keys.includes(k));
const validPaper=p=>only(p,['exam','paper'])&&Object.hasOwn(EXAM_NAMES,p.exam)&&plain(p.paper,65)&&/\b(?:19|20)\d{2}\b/.test(p.paper);
const validSlot=d=>validDate(d)&&(d==='2026-12-31'||[1,4,7,10,13,16,19,22,25,28].includes(Number(d.slice(-2))))&&d>='2026-12-31';
export function validatePool(pool){
 if(!only(pool,['version','questions'])||pool.version!==1||!Array.isArray(pool.questions)||pool.questions.length>400)throw Error('Invalid approved quiz export');
 const dates=new Set(),ids=new Set(),fingerprints=new Set();
 for(const q of pool.questions){
  if(!only(q,['approved','date','id','subject','stem','options','answer','explanation','appearances'])||q.approved!==true||!validSlot(q.date)||!plain(q.id,90)||!plain(q.subject,40)||!plain(q.stem,240)||!Array.isArray(q.options)||q.options.length!==4||!q.options.every(o=>plain(o,60))||new Set(q.options.map(norm)).size!==4||!Number.isInteger(q.answer)||q.answer<0||q.answer>=4||!plain(q.explanation,200)||!Array.isArray(q.appearances)||!q.appearances.length||q.appearances.length>12||!q.appearances.every(validPaper)||new Set(q.appearances.map(p=>p.exam+'|'+norm(p.paper))).size!==q.appearances.length)throw Error('Invalid or unapproved quiz entry');
  const fp=norm(q.stem)+'|'+q.options.map(norm).sort().join('|');
  if(dates.has(q.date)||ids.has(q.id)||fingerprints.has(fp))throw Error('Duplicate quiz date, id or question');
  dates.add(q.date);ids.add(q.id);fingerprints.add(fp);
 }
 return pool.questions;
}
export const questionFor=(pool,date)=>validatePool(pool).find(q=>q.date===date)||null;
export function nextSlots(from,count,used=[]){
 if(!validDate(from)||!Number.isInteger(count)||count<0||count>120)throw Error('Invalid scheduling request');
 const slots=[],taken=new Set(used);
 for(let d=Date.parse(from);slots.length<count;d+=86400000){
  const day=new Date(d).toISOString().slice(0,10);
  if(validSlot(day)&&!taken.has(day))slots.push(day);
 }
 return slots;
}
export function rankQuestions(rows){
 const groups=new Map(),answers=new Map();
 for(const q of rows){
  const stemKey=norm(q.stem)+'|'+q.options.map(norm).sort().join('|'),answerKey=norm(q.options[q.answer]);
  if(!answers.has(stemKey))answers.set(stemKey,new Set());answers.get(stemKey).add(answerKey);
  const key=stemKey+'|'+answerKey;
  if(!groups.has(key))groups.set(key,{...q,appearances:[]});
  const g=groups.get(key);
  for(const p of q.appearances)if(!g.appearances.some(x=>x.exam===p.exam&&norm(x.paper)===norm(p.paper)))g.appearances.push(p);
 }
 return [...groups.values()].filter(q=>answers.get(norm(q.stem)+'|'+q.options.map(norm).sort().join('|')).size===1).map(q=>({...q,appearances:q.appearances.slice(0,12),score:35*Math.min(q.appearances.length-1,4)/4+25*Math.max(0,Math.min(1,(Math.max(...q.appearances.map(p=>Number(p.paper.match(/\b(?:19|20)\d{2}\b/)[0])))-2016)/10))+20*(q.stem.length<=170?1:.5)})).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
}
// Avoid consecutive subjects when possible, without discarding high-ranked eligible questions.
export function balanceQuestions(rows,previousSubject=''){
 const remaining=[...rows],out=[];
 while(remaining.length){
  let i=remaining.findIndex(q=>q.subject!==previousSubject);if(i<0)i=0;
  const [q]=remaining.splice(i,1);out.push(q);previousSubject=q.subject;
 }
 return out;
}

// Select a strong but balanced batch: favor unused subjects and exam families.
export function balancedBatch(rows,count,history=[]){
 if(!Number.isInteger(count)||count<1||count>120)throw Error('Invalid batch size');
 const selected=[],seenIds=new Set(history.map(q=>q.id)),seenKeys=new Set(history.map(q=>norm(q.stem)+'|'+q.options.map(norm).sort().join('|'))), subjects=new Map(),exams=new Map();
 for(const q of history.slice(-20)){subjects.set(q.subject,(subjects.get(q.subject)||0)+1);const e=q.appearances[0].exam;exams.set(e,(exams.get(e)||0)+1);}
 const key=q=>norm(q.stem)+'|'+q.options.map(norm).sort().join('|');
 const score=q=>q.score-6*(subjects.get(q.subject)||0)-3*(exams.get(q.appearances[0].exam)||0);
 const pending=rows.filter(q=>!seenIds.has(q.id)&&!seenKeys.has(key(q)));
 while(selected.length<count&&pending.length){
  let best=0;for(let i=1;i<pending.length;i++)if(score(pending[i])>score(pending[best]))best=i;
  const [q]=pending.splice(best,1);if(seenIds.has(q.id)||seenKeys.has(key(q)))continue;
  selected.push(q);seenIds.add(q.id);seenKeys.add(key(q));
  subjects.set(q.subject,(subjects.get(q.subject)||0)+1);const e=q.appearances[0].exam;exams.set(e,(exams.get(e)||0)+1);
 }
 return selected;
}
