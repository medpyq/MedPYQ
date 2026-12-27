// Daily public snapshots; never expose or write the source question bank.
'use strict';
const DAY=86400000, OFFSET=19800000;
const EXAMS=['neet-pg','inicet','fmge','upsc-cms'];
const SUBJECTS=['medicine','surgery','pathology','pharmacology','microbiology','anatomy','physiology','biochemistry','fmt','cfm','ent','ophthalmology','obg','paediatrics','orthopaedics','psychiatry','dermatology','anaesthesia','radiology'];
const dayKey=now=>new Date(now+OFFSET).toISOString().slice(0,10);
const dayStart=date=>Date.parse(date+'T00:00:00+05:30');
const fields=['q','legacy_qid','exam','year_paper','year','stem','img','options','ans_key','explanation','subject','topic','bankSubject'];
const valid=q=>q&&typeof q.q==='string'&&q.q.trim()&&typeof q.stem==='string'&&q.stem.trim()&&Array.isArray(q.options)&&q.options.length>=2&&q.options.every(x=>typeof x==='string'&&x.trim())&&typeof q.ans_key==='string'&&/^[A-F]$/.test(q.ans_key)&&q.ans_key.charCodeAt(0)-65<q.options.length;
const legacy=q=>q.year_paper==='2026 January'&&typeof q.legacy_qid==='string'&&/^FMGE2026-JAN-Q\d+$/i.test(q.legacy_qid)&&'F'+Number(q.legacy_qid.toUpperCase().split('-Q').at(-1))===q.q?q.legacy_qid:q.q;
const examFromId=id=>/^N\d+$/i.test(id)?'neet-pg':/^(IN|INI)\d+$/i.test(id)?'inicet':/^(CMS|UPSC)\d+$/i.test(id)?'upsc-cms':/^F\d+$|^FMGE2026-JAN-Q\d+$/i.test(id)?'fmge':null;
const normal=x=>String(x??'').trim().replace(/\s+/g,' ');
function corrected(q,exam,overrides){
 const ids=new Set([q.q,q.uid,q.legacy_qid,legacy(q)].filter(Boolean).map(x=>String(x).toUpperCase()));
 const matches=Object.entries(overrides||{}).filter(([id,e])=>e&&ids.has(id.toUpperCase())&&(e.examKey?e.examKey===exam:examFromId(id)===exam)).map(([,e])=>e).sort((a,b)=>(Number(b.updatedAt)||0)-(Number(a.updatedAt)||0));
 if(!matches.length)return q;
 const edit=matches[0],signature=e=>JSON.stringify([e.optionText??e.ans_key,e.explanation]);
 if(matches.some(e=>(Number(e.updatedAt)||0)===(Number(edit.updatedAt)||0)&&signature(e)!==signature(edit)))return null;
 let ans=edit.ans_key;
 if(typeof edit.optionText==='string'){
  const options=q.options.map((x,i)=>normal(x)===normal(edit.optionText)?i:-1).filter(i=>i>=0);
  if(options.length!==1)return null;
  ans=String.fromCharCode(65+options[0]);
 }
 const next={...q,ans_key:ans,explanation:typeof edit.explanation==='string'?edit.explanation:q.explanation};
 return valid(next)?next:null;
}
function poolFor(records,exam,overrides){
 const seen=new Set(),out=[];
 for(const q of Object.values(records||{})){
  if(!valid(q))continue;
  const next=corrected(q,exam,overrides);
  if(!next||seen.has(legacy(q)))continue;
  seen.add(legacy(q));out.push(next);
 }
 return out;
}
function dailyRecord(exam,subject,pool,date,avoid){
 const startsAt=dayStart(date);
 if(!EXAMS.includes(exam)||!SUBJECTS.includes(subject)||!pool.length||!Number.isFinite(startsAt))throw Error('Invalid daily source');
 const offset=Math.floor(startsAt/DAY)%pool.length;
 let q=pool[offset];
 if(pool.length>1&&legacy(q)===avoid)q=pool[(offset+1)%pool.length];
 const question={uid:legacy(q)};
 for(const k of fields)if(q[k]!=null)question[k]=q[k];
 return {exam,subject,date,startsAt,expiresAt:startsAt+DAY,question};
}
async function fillDaily(db,now=Date.now()){
 const read=async path=>(await db.ref(path).get()).val();
 const today=dayKey(now),tomorrow=dayKey(now+DAY),yesterday=dayKey(now-DAY);
 const results=await Promise.allSettled(EXAMS.map(async exam=>{
  const base='public_qotd/'+exam;
  const [previous,current,next]=await Promise.all([read(base+'/'+yesterday),read(base+'/'+today),read(base+'/'+tomorrow)]);
  if(current!=null&&next!=null)return {exam,published:0};
  // Respect existing admin publications; continue the most recent selected subject if possible.
  const preferred=current?.subject||previous?.subject||'medicine';
  const subjects=[...new Set([...(SUBJECTS.includes(preferred)?[preferred]:[]),...SUBJECTS])];
  let pool=[],subject;
  for(const candidate of subjects){
   const [bank,overrides]=await Promise.all([read('question_banks/'+exam+'/'+candidate),read('question_edits/'+candidate+'/overrides')]);
   pool=poolFor(bank,exam,overrides);
   if(pool.length){subject=candidate;break;}
  }
  if(!pool.length)throw Error(exam+': no valid daily questions');
  let prior=previous?.question?.uid,published=0;
  for(const [date,existing] of [[today,current],[tomorrow,next]]){
   if(existing!=null){prior=existing.question?.uid;continue;}
   const record=dailyRecord(exam,subject,pool,date,prior);
   // Transaction prevents a concurrent manual publication from being overwritten.
   const result=await db.ref(base+'/'+date).transaction(value=>value==null?record:undefined);
   if(result.committed)published++;
   prior=result.snapshot.val()?.question?.uid;
  }
  return {exam,published};
 }));
 const failures=results.filter(r=>r.status==='rejected');
 if(failures.length)throw Error(failures.map(r=>r.reason.message).join('; '));
 return results.map(r=>r.value);
}
module.exports={DAY,EXAMS,dayKey,dayStart,poolFor,dailyRecord,fillDaily};
