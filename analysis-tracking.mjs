// Uses existing private preferences subtree; no Firebase rules changes.
import {EXAMS,SUBJECTS,safeKey,canonical,dayKey,nextAttempt,nextDay,count} from './analysis-core.mjs';
export async function trackAnswer({uid,exam,subject,id,correct,transaction,now=Date.now()}){
 subject=canonical(subject);if(!safeKey(uid)||!EXAMS.includes(exam)||!SUBJECTS.includes(subject)||!safeKey(id)||typeof correct!=='boolean')return;
 const base='users/'+uid+'/preferences/analysisTracking/'+exam;
 await Promise.all([transaction(base+'/questions/'+subject+'/'+id,old=>nextAttempt(old,correct,now)),transaction(base+'/daily/'+dayKey(now),old=>nextDay(old,'answer',correct))]);
}
export async function trackRecall({uid,exam,grade,transaction,now=Date.now()}){
 if(!safeKey(uid)||!EXAMS.includes(exam)||![0,1,2].includes(grade))return;
 await transaction('users/'+uid+'/preferences/analysisTracking/'+exam+'/daily/'+dayKey(now),old=>nextDay(old,'recall',grade!==0));
}
// Accumulate only visible test time; first selection vs final selection for changed-answer analysis.
export function makeTestTracking(saved={}){
 const times={...saved.times},first={...saved.first},changes={...saved.changes};let index=null,started=null;
 function stop(now=Date.now()){if(index!==null&&started!==null)times[index]=count(times[index])+Math.max(0,now-started);started=null;}
 function start(i,visible,now=Date.now()){stop(now);index=i;started=visible?now:null;}
 function selected(i,answer,prior){if(!first[i])first[i]=answer;if(prior&&prior!==answer)changes[i]=count(changes[i])+1;}
 return {start,stop,selected,snapshot(now=Date.now()){const result={...times};if(index!==null&&started!==null)result[index]=count(result[index])+Math.max(0,now-started);return {times:result,first:{...first},changes:{...changes}};}};
}
export function summarizeTest(questions,state,tracking,canonicalSubject){
 const subjects={},segments=Array.from({length:4},()=>({correct:0,wrong:0,skipped:0}));let visibleMs=0,viewed=0,correctToWrong=0,wrongToCorrect=0;
 for(const [i,q] of questions.entries()){
  const ans=state[i]?.ans,initial=tracking.first[i],status=!ans?'skipped':ans===q.ans_key?'correct':'wrong',ms=count(tracking.times[i]);
  const tags=(Array.isArray(q.subject)?q.subject:[q.subject]).flatMap(t=>String(t||'').split(/[,;]/));
  const key=canonicalSubject(q.bankSubject)||tags.map(canonicalSubject).find(Boolean)||'unmapped';
  const subject=subjects[key]||={correct:0,wrong:0,skipped:0,ms:0};subject[status]++;subject.ms+=ms;
  segments[Math.min(3,Math.floor(i*4/questions.length))][status]++;
  visibleMs+=ms;if(ms>0)viewed++;
  if(initial&&ans&&initial!==ans){if(initial===q.ans_key)correctToWrong++;else if(ans===q.ans_key)wrongToCorrect++;}
 }
 return {version:1,visibleMs,viewed,correctToWrong,wrongToCorrect,subjects,segments};
}
