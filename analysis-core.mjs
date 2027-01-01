// Deterministic student analytics. No raw question content or paid AI calls.
export const SUBJECTS=['anatomy','physiology','biochemistry','pharmacology','microbiology','pathology','fmt','cfm','ent','ophthalmology','medicine','surgery','obg','paediatrics','orthopaedics','psychiatry','dermatology','anaesthesia','radiology'];
export const EXAMS=['neet-pg','inicet','fmge','upsc-cms'];
export const canonical=s=>({pediatrics:'paediatrics',anesthesiology:'anaesthesia',anesthesia:'anaesthesia',orthopedics:'orthopaedics',ophthal:'ophthalmology'}[String(s||'').toLowerCase()]||String(s||'').toLowerCase());
export const subjectLabel=s=>({cfm:'Community Medicine',fmt:'Forensic Medicine',ent:'ENT',obg:'Obstetrics & Gynaecology'}[s]||s.replace(/[-_]/g,' ').replace(/\b\w/g,c=>c.toUpperCase()));
export const safeKey=k=>typeof k==='string'&&k.length>0&&k.length<=200&&!/[.#$\[\]/\x00-\x1f\x7f]/.test(k);
export const count=n=>Number.isFinite(n)&&n>=0?Math.floor(n):0;
export const accuracy=(c,n)=>n>0?Math.round(c/n*100):null;
export const dayKey=(ms=Date.now())=>new Date(ms+19800000).toISOString().slice(0,10);
export const daysBefore=(n,now=Date.now())=>dayKey(now-n*86400000);
export const isDay=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(Date.parse(s)).toISOString().slice(0,10)===s;
export function validTimestamp(t,now=Date.now()){return Number.isFinite(t)&&t>0&&t<=now+60000;}
export function indexedRows(record,now=Date.now()){
 if(record?.version!==1||!validTimestamp(record.builtAt,now)||!Number.isInteger(record.count)||record.count<0)return null;
 const rows=Object.values(record.entries||{});if(rows.length!==record.count||rows.some(r=>!safeKey(r?.uid)||typeof r.q!=='string'||!safeKey(r.key)))return null;
 // Older indexes may still describe an indexed snapshot; never label them live.
 return rows;
}
const stateOf=r=>typeof r?.correct==='boolean'?(r.correct?'correct':'wrong'):['correct','wrong','read','left'].includes(r?.state)?r.state:null;
function newest(a,b){if(!a)return b;if(!b)return a;return (b.timestamp||0)>(a.timestamp||0)?b:a;}
function tally(records){const vals=[...records.values()];const correct=vals.filter(r=>stateOf(r)==='correct').length,wrong=vals.filter(r=>stateOf(r)==='wrong').length;return {correct,wrong,attempted:correct+wrong,read:vals.filter(r=>stateOf(r)==='read').length,left:vals.filter(r=>stateOf(r)==='left').length,accuracy:accuracy(correct,correct+wrong)};}
export function summarize({exam,solved={},index=null,bookmarks={},tracked={},now=Date.now()}){
 const allRecords=new Map(),allBank=new Set(),allCovered=new Set(),allBookmarks=new Set(),subjects=[];
 const keys=exam==='upsc-cms'?['medicine','paediatrics','surgery','obg','cfm']:SUBJECTS;
 for(const key of keys){
  const rows=indexedRows(index?.[key],now),bank=rows===null?null:new Set(rows.map(r=>r.uid)),records=new Map();
  for(const [k,v] of Object.entries(solved||{}))if(canonical(k)===key)for(const [id,r] of Object.entries(v||{}))if(safeKey(id)&&stateOf(r))records.set(id,newest(records.get(id),r));
  const metrics=tally(records),covered=bank===null?null:[...bank].filter(id=>records.has(id)&&['correct','wrong'].includes(stateOf(records.get(id)))).length;
  if(bank!==null)for(const id of bank){allBank.add(id);if(records.has(id)&&['correct','wrong'].includes(stateOf(records.get(id))))allCovered.add(id);}
  for(const [id,r] of records)allRecords.set(id,newest(allRecords.get(id),r));
  const saved=Object.entries(bookmarks||{}).filter(([id,b])=>safeKey(id)&&b?.exam===exam&&canonical(b.subject)===key);
  for(const [id] of saved)allBookmarks.add(id);
  const dates=[...records.values()].map(r=>r.timestamp).filter(t=>validTimestamp(t,now));
  subjects.push({key,name:subjectLabel(key),...metrics,bank,records,rows,covered,total:bank?.size??null,coverage:accuracy(covered,bank?.size),bookmarked:saved.length,due:saved.filter(([,b])=>Number.isFinite(b.next_review_date)&&b.next_review_date<=now).length,last:dates.length?Math.max(...dates):null,unseen:bank===null?null:[...bank].filter(id=>!records.has(id)).length});
 }
 const complete=subjects.every(s=>s.bank!==null);
 const result={...tally(allRecords),subjects,allRecords,allBank,complete,total:complete?allBank.size:null,covered:complete?allCovered.size:null,coverage:complete?accuracy(allCovered.size,allBank.size):null,bookmarked:allBookmarks.size,
 due:subjects.reduce((n,s)=>n+s.due,0),tracked:trackingSummary(tracked),indexDates:subjects.map(s=>index?.[s.key]?.builtAt).filter(t=>validTimestamp(t,now))};
 return result;
}
export function trackingSummary(tracked={}){
 const all=new Map();for(const [sub,items] of Object.entries(tracked||{}))if(SUBJECTS.includes(canonical(sub)))for(const [id,r] of Object.entries(items||{}))if(safeKey(id)&&r&&typeof r.firstCorrect==='boolean'&&count(r.attempts)>0){const old=all.get(id);if(!old||(r.lastAt||0)>(old.lastAt||0))all.set(id,{...r,id,subject:canonical(sub)});}
 const rows=[...all.values()],repeated=rows.filter(r=>r.attempts>1),firstCorrect=rows.filter(r=>r.firstCorrect).length;
 return {rows,total:rows.length,firstCorrect,firstAccuracy:accuracy(firstCorrect,rows.length),repeatQuestions:repeated.length,revisionAccuracy:accuracy(repeated.filter(r=>r.lastCorrect===true).length,repeated.length),persistent:rows.filter(r=>count(r.wrongStreak)>=2),improved:rows.filter(r=>!r.firstCorrect&&r.lastCorrect===true),forgotten:rows.filter(r=>r.lastCorrect===false&&r.everCorrect===true),reasons:rows.reduce((acc,r)=>{if(r.reason&&MISTAKES.includes(r.reason))acc[r.reason]=(acc[r.reason]||0)+1;return acc;},{})};
}
export const MISTAKES=['Conceptual error','Silly mistake','Misread question','Confusing options','Knowledge gap','Time pressure','Guesswork'];
export function nextAttempt(old,correct,now=Date.now()){
 const prior=old&&typeof old.firstCorrect==='boolean'&&count(old.attempts)>0?old:null;
 return {firstCorrect:prior?.firstCorrect??correct,firstAt:prior?.firstAt??now,lastCorrect:correct,lastAt:now,attempts:count(prior?.attempts)+1,correct:count(prior?.correct)+(correct?1:0),wrongStreak:correct?0:count(prior?.wrongStreak)+1,everCorrect:correct||prior?.everCorrect===true,...(MISTAKES.includes(prior?.reason)?{reason:prior.reason}:{})};
}
export function nextDay(old,kind,correct){
 const o=old||{};return {attempts:count(o.attempts)+(kind==='answer'?1:0),correct:count(o.correct)+(kind==='answer'&&correct?1:0),recalls:count(o.recalls)+(kind==='recall'?1:0),recalled:count(o.recalled)+(kind==='recall'&&correct?1:0)};
}
export function activity(daily={},history=[],now=Date.now(),length=84){
 const map=new Map();for(const [d,v] of Object.entries(daily||{}))if(isDay(d)&&d<=dayKey(now))map.set(d,{attempts:count(v?.attempts),correct:Math.min(count(v?.correct),count(v?.attempts)),recalls:count(v?.recalls),recalled:Math.min(count(v?.recalled),count(v?.recalls)),tests:0});
 for(const t of history)if(validTimestamp(t.timestamp,now)){const d=dayKey(t.timestamp),v=map.get(d)||{attempts:0,correct:0,recalls:0,recalled:0,tests:0};v.tests++;map.set(d,v);}
 const active=v=>v&&(v.attempts+v.recalls+v.tests>0);
 const rows=Array.from({length},(_,i)=>{const day=daysBefore(length-i-1,now);return {day,...(map.get(day)||{attempts:0,correct:0,recalls:0,recalled:0,tests:0})};});
 let streak=0,longest=0,prev=null,run=0;const dates=[...map].filter(([,v])=>active(v)).map(([d])=>d).sort();for(const d of dates){run=prev&&Date.parse(d)-Date.parse(prev)===86400000?run+1:1;longest=Math.max(longest,run);prev=d;}
 let n=active(map.get(dayKey(now)))?0:1;while(active(map.get(daysBefore(n,now)))){streak++;n++;}
 const period=n=>rows.slice(-n).reduce((a,v)=>({attempts:a.attempts+v.attempts,correct:a.correct+v.correct,recalls:a.recalls+v.recalls,recalled:a.recalled+v.recalled,tests:a.tests+v.tests,days:a.days+(active(v)?1:0)}),{attempts:0,correct:0,recalls:0,recalled:0,tests:0,days:0});
 return {rows,streak,longest,week:period(7),month:period(30),today:period(1),trackedDays:dates.length};
}
// Compare recorded weekly answers only; never invent a zero accuracy for empty weeks.
export function weeklyAccuracy(rows=[],weeks=6,minAnswers=10){
 const series=[];
 for(let end=rows.length;end>Math.max(0,rows.length-weeks*7);end-=7){
  const w=rows.slice(Math.max(0,end-7),end),attempts=w.reduce((n,d)=>n+count(d.attempts),0),correct=w.reduce((n,d)=>n+Math.min(count(d.correct),count(d.attempts)),0);
  series.unshift({from:w[0].day,to:w.at(-1).day,attempts,correct,accuracy:accuracy(correct,attempts),enough:attempts>=minAnswers});
 }
 const latest=series.at(-1),previous=series.at(-2);
 return {series,change:latest?.enough&&previous?.enough?latest.accuracy-previous.accuracy:null};
}
// These are evidence labels for saved answers, not an estimate of clinical mastery.
export function subjectEvidence(subject){
 if(count(subject?.attempted)<10)return {label:subject?.attempted?'Limited data':'Not attempted',tone:'neutral'};
 if(subject.accuracy<60)return {label:'Needs practice',tone:'review'};
 if(subject.accuracy<80)return {label:'Developing',tone:'developing'};
 return {label:'Consistent accuracy',tone:'strong'};
}
export function priority(subjects){return subjects.filter(s=>s.wrong>0||s.unseen>0).sort((a,b)=>((b.wrong*2+Math.min(b.unseen||0,20))-(a.wrong*2+Math.min(a.unseen||0,20)))||a.name.localeCompare(b.name));}
export function topicGroups(rows,records,curriculum=[]){
 const groups=new Map();for(const r of rows||[]){if(!safeKey(r.uid))continue;const chapters=(curriculum||[]).flatMap(c=>typeof c==='string'?[c]:c.chapters||[]);const explicit=Array.isArray(r.subject)?r.subject:[];const exact=explicit.map(t=>chapters.find(c=>c.toLowerCase()===String(t).trim().toLowerCase())).filter(Boolean);const raw=exact.length===explicit.length&&exact.length?exact:(Array.isArray(r.topic)?r.topic:String(r.topic||'').split(/[,;]/));const tags=[...new Set(raw.filter(t=>typeof t==='string'&&t.trim()).map(t=>chapters.find(c=>c.toLowerCase()===t.trim().toLowerCase())||t.trim().slice(0,180)))];for(const tag of tags.length?tags:['Uncategorized']){if(!groups.has(tag))groups.set(tag,new Set());groups.get(tag).add(r.uid);}}
 return [...groups].map(([name,ids])=>{const rec=new Map([...ids].filter(id=>records.has(id)).map(id=>[id,records.get(id)]));return {name,ids:[...ids],total:ids.size,...tally(rec)};}).sort((a,b)=>b.wrong-a.wrong||b.total-a.total||a.name.localeCompare(b.name));
}
export function unitGroups(groups,curriculum,records){
 return (curriculum||[]).filter(u=>u&&typeof u.unit==='string'&&Array.isArray(u.chapters)).map(u=>{const ids=[...new Set(groups.filter(g=>u.chapters.includes(g.name)).flatMap(g=>g.ids))];return {name:u.unit,ids,total:ids.length,...tally(new Map(ids.filter(id=>records.has(id)).map(id=>[id,records.get(id)])))};}).filter(u=>u.total>0);
}
export function recurringConcepts(clusters,indexByExam,selected,records){
 const lookup=new Map();for(const [exam,rows] of Object.entries(indexByExam))for(const r of rows||[]){for(const raw of new Set([r.uid,r.q])){const id=String(raw).toUpperCase();if(!lookup.has(id))lookup.set(id,[]);lookup.get(id).push({...r,exam});}}
 const results=[];for(const c of Object.values(clusters||{})){
 if(!c||typeof c.title!=='string'||!Array.isArray(c.qids))continue;
 const papers=new Set(),exams=new Set(),ids=new Set();for(const id of c.qids)for(const r of lookup.get(String(id).toUpperCase())||[]){if(typeof r.year_paper==='string'&&r.year_paper.trim()){papers.add(r.exam+'|'+r.year_paper.trim());exams.add(r.exam);}if(r.exam===selected)ids.add(r.uid);}
 if(!ids.size||papers.size<2)continue;const rec=new Map([...ids].filter(id=>records.has(id)).map(id=>[id,records.get(id)]));const m=tally(rec);results.push({name:c.title.slice(0,180),papers:papers.size,exams:[...exams],ids:[...ids],...m,unseen:[...ids].filter(id=>!records.has(id)).length});
 }return results.sort((a,b)=>(b.papers+b.wrong*2+b.unseen)-(a.papers+a.wrong*2+a.unseen)||a.name.localeCompare(b.name));
}
export function testMetrics(history){
 const valid=history.filter(t=>Number.isFinite(t.correct)&&t.correct>=0&&Number.isFinite(t.wrong)&&t.wrong>=0),correct=valid.reduce((n,t)=>n+t.correct,0),wrong=valid.reduce((n,t)=>n+t.wrong,0);
 const attempts=history.filter(t=>Number.isFinite(t.score)&&Number.isFinite(t.maxScore)&&t.maxScore>0),normalized=attempts.map(t=>Math.round(t.score/t.maxScore*100));
 return {total:history.length,correct,wrong,accuracy:accuracy(correct,correct+wrong),skipped:history.reduce((n,t)=>n+count(t.skipped),0),best:normalized.length?Math.max(...normalized):null,average:normalized.length?Math.round(normalized.reduce((a,b)=>a+b,0)/normalized.length):null,recent:normalized[0]??null};
}
export function targetPace(target,total,covered,now=Date.now()){if(!isDay(target)||total===null||covered===null)return null;const days=Math.ceil((Date.parse(target)-Date.parse(dayKey(now)))/86400000);return days>0?{days,remaining:Math.max(0,total-covered),pace:Math.ceil(Math.max(0,total-covered)/days)}:null;}
export function reviewDrill(exam,subject,ids){return EXAMS.includes(exam)&&SUBJECTS.includes(subject)&&Array.isArray(ids)&&ids.length>0&&ids.every(safeKey)?{exam,subject,ids:[...new Set(ids)]}:null;}

export function approvedConcepts(approved,indexByExam,selected,subject,records){
 const lookup=new Map();for(const [ex,rows] of Object.entries(indexByExam))for(const r of rows||[])lookup.set(ex+'/'+subject+'/'+r.uid,r);
 const results=[];for(const t of Object.values(approved||{})){if(typeof t?.title!=='string')continue;const papers=new Set(),exams=new Set(),ids=new Set();
 for(const m of Object.values(t.members||{})){if(m?.bank!==subject)continue;const r=lookup.get(m.source+'/'+m.bank+'/'+m.id);if(!r)continue;if(r.year_paper?.trim()){papers.add(m.source+'|'+r.year_paper.trim());exams.add(m.source);}if(m.source===selected)ids.add(r.uid);}
 if(!ids.size)continue;const m=tally(new Map([...ids].filter(id=>records.has(id)).map(id=>[id,records.get(id)])));results.push({name:t.title.slice(0,180),papers:papers.size,exams:[...exams],ids:[...ids],...m,unseen:[...ids].filter(id=>!records.has(id)).length,approved:true});
 }return results.sort((a,b)=>b.papers-a.papers||b.wrong-a.wrong||a.name.localeCompare(b.name));
}
