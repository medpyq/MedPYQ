import {validExam,fmgeTestId} from './app-core.mjs';
import {questionRefId,matchesQuestionId} from './fmge-ids.mjs';
import {validAnswer,applyCorrection} from './question-sync.mjs';
export const EXAMS=['neet-pg','inicet','fmge','upsc-cms'];
export const IST_OFFSET=19800000,DAY=86400000;
export const dayKey=(now=Date.now())=>new Date(now+IST_OFFSET).toISOString().slice(0,10);
export const dayStart=date=>Date.parse(date+'T00:00:00+05:30');
const safe=v=>typeof v==='string'&&v.length>0&&!/[.#$\[\]/\x00-\x1f]/.test(v);
export function validQuestion(q){return !!q&&typeof q.q==='string'&&typeof q.stem==='string'&&q.stem.trim()&&Array.isArray(q.options)&&q.options.length>=2&&validAnswer(q.ans_key,q);}
export function questionSnapshot(q){if(!validQuestion(q))throw Error('Invalid question');const out={uid:questionRefId(q)};for(const k of ['q','legacy_qid','exam','year_paper','year','stem','img','options','ans_key','explanation','subject','topic','bankSubject'])if(q[k]!==undefined&&q[k]!==null)out[k]=q[k];return out;}
export function buildDailySchedule(exam,subject,questions,days=30,now=Date.now()){
 if(!validExam(exam)||!safe(subject)||!Number.isInteger(days)||days<1||days>90)throw Error('Invalid schedule');
 const seen=new Set(),pool=questions.filter(q=>validQuestion(q)&&!seen.has(questionRefId(q))&&seen.add(questionRefId(q)));
 if(!pool.length)throw Error('No valid questions in this bank');
 const start=dayStart(dayKey(now)),offset=Math.floor(start/DAY)%pool.length;
 return Object.fromEntries(Array.from({length:days},(_,i)=>{
  const startsAt=start+i*DAY,date=dayKey(startsAt);
  return [date,{exam,subject,date,startsAt,expiresAt:startsAt+DAY,question:questionSnapshot(pool[(offset+i)%pool.length])}];
 }));
}
export function validDaily(record,exam,now=Date.now()){return record?.exam===exam&&record.date===dayKey(now)&&record.startsAt<=now&&record.expiresAt>now&&validQuestion(record.question);}
export function demoRecord(exam,paper,questions,now=Date.now()){
 if(!validExam(exam)||typeof paper.id!=='string'||!/^[a-zA-Z0-9_-]+(?:\.json)?$/.test(paper.id)||typeof paper.title!=='string'||!Number.isFinite(paper.time)||paper.time<=0||!Array.isArray(questions)||!questions.length||questions.some(q=>!validQuestion(q)))throw Error('Invalid demo paper');
 const list=questions.map(questionSnapshot);
 if(new Set(list.map(q=>q.uid)).size!==list.length)throw Error('Duplicate questions in demo paper');
 if(exam==='fmge'&&list.length!==150)throw Error('Publish only a complete 150-question FMGE paper');
 return {exam,id:paper.id,title:paper.title,time:paper.time,count:list.length,publishedAt:now,questions:list};
}
export function demoMeta(record){const {questions,...meta}=record;return meta;}
export function validDemo(record,exam){return record?.exam===exam&&record.count===record.questions?.length&&!!record.count&&record.questions.every(validQuestion)&&typeof record.id==='string'&&Number.isFinite(record.time)&&record.time>0;}
export function demoTestId(record){return 'demo-'+record.exam+'-'+record.id;}
export function snapshotCorrectionPatch(exam,source,edit,daily,paper){
 const patch={},id=questionRefId(source);
 for(const [date,entry] of Object.entries(daily||{})){
  if(entry?.exam!==exam||!matchesQuestionId(entry.question,id)||!/^\d{4}-\d{2}-\d{2}$/.test(date))continue;
  const q=applyCorrection(entry.question,edit);patch['public_qotd/'+exam+'/'+date+'/question/ans_key']=q.ans_key;patch['public_qotd/'+exam+'/'+date+'/question/explanation']=q.explanation||'';
 }
 if(paper?.exam===exam&&Array.isArray(paper.questions))paper.questions.forEach((old,i)=>{
  if(matchesQuestionId(old,id)){const q=applyCorrection(old,edit);patch['demo_papers/'+exam+'/questions/'+i+'/ans_key']=q.ans_key;patch['demo_papers/'+exam+'/questions/'+i+'/explanation']=q.explanation||'';}
 });
 return patch;
}
