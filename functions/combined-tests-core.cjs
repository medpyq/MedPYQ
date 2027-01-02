'use strict';
const SUBJECTS=['anatomy','physiology','biochemistry','pathology','pharmacology','microbiology','fmt','cfm','medicine','surgery','ent','ophthalmology','obg','paediatrics','orthopaedics','psychiatry','dermatology','anaesthesia','radiology'];
const REASONS=['concept-gap','recall-gap','misread','option-confusion','careless','changed-answer','time-pressure','other'];
const CONFIDENCE=['sure','doubt','guess'];
const key=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(x)&&!Object.hasOwn(Object.prototype,x)&&x!=='prototype';
const fail=m=>{throw Error(m);};
function string(x,label,max=200,optional=false){if(optional&&(x===undefined||x===null||x===''))return '';if(typeof x!=='string'||!x.trim()||x.length>max)fail('Invalid '+label);return x.trim();}
function number(x,label,min,max,integer=false){if(typeof x!=='number'||!Number.isFinite(x)||x<min||x>max||(integer&&!Number.isInteger(x)))fail('Invalid '+label);return x;}
function date(x,label){if(typeof x==='number')return number(x,label,0,4102444800000,true);if(typeof x!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(x))fail(label+' must include a time zone');return number(Date.parse(x),label,0,4102444800000,true);}
function subjects(x){if(!Array.isArray(x)||!x.length||x.some(s=>!SUBJECTS.includes(s)))fail('Choose valid subjects');return [...new Set(x)];}
function validate(raw){
 if(!raw||typeof raw!=='object'||!key(raw.testId))fail('Test ID must be 1–80 letters, numbers, underscores or hyphens');
 const id=raw.testId,title=string(raw.title,'title'),sub=subjects(raw.subjects??[raw.subject]);
 const topics=raw.topics;if(!Array.isArray(topics)||!topics.length||topics.length>100)fail('Provide 1–100 syllabus topics');
 const syllabus=[...new Set(topics.map(t=>string(t,'topic',160)))];
 const startAt=date(raw.startAt,'Start'),endAt=date(raw.endAt,'End'),durationMinutes=number(raw.durationMinutes,'duration',1,600,true);
 if(endAt-startAt<durationMinutes*60000)fail('Availability window must fit the full test duration');
 const m=raw.marking||{};const marking={correct:number(m.correct??4,'correct marks',0,100),incorrect:number(m.incorrect??-1,'incorrect marks',-100,0),unattempted:number(m.unattempted??0,'unattempted marks',-100,0)};
 if(!Array.isArray(raw.questions)||!raw.questions.length||raw.questions.length>300)fail('Provide 1–300 questions');
 if(raw.totalQuestions!==undefined&&raw.totalQuestions!==raw.questions.length)fail('Question count does not match');
 const ids=new Set();
 const questions=raw.questions.map((q,i)=>{
  if(!q||typeof q!=='object')fail('Invalid question '+(i+1));
  if(!key(q.id)||ids.has(q.id))fail('Missing or duplicate question ID at '+(i+1));ids.add(q.id);
  if(!sub.includes(q.subject))fail('Unselected subject in '+q.id);
  const topic=string(q.topic,'topic',160);if(!syllabus.includes(topic))fail('Question topic must match the declared syllabus: '+q.id);
  if(!Array.isArray(q.options)||q.options.length<2||q.options.length>6)fail('Provide 2–6 options for '+q.id);
  const options=q.options.map(o=>string(o,'option',1200));if(new Set(options.map(o=>o.toLowerCase())).size!==options.length)fail('Duplicate options in '+q.id);
  const supplied=q.correctAnswer;const correctAnswer=typeof supplied==='string'&&/^[A-F]$/i.test(supplied)?supplied.toUpperCase().charCodeAt(0)-65:supplied;
  number(correctAnswer,'correct answer (zero-based index or A–F)',0,options.length-1,true);
  const difficulty=q.difficulty??'moderate';if(!['basic','moderate','advanced'].includes(difficulty))fail('Invalid difficulty in '+q.id);
  const image=string(q.image,'image URL',1000,true);if(image){let url;try{url=new URL(image)}catch{fail('Invalid image URL')};if(url.protocol!=='https:'||url.username||url.password)fail('Image URL must use HTTPS');}
  let optionExplanations=[];if(q.optionExplanations!==undefined){if(!Array.isArray(q.optionExplanations)||q.optionExplanations.length!==options.length)fail('Option explanations must match options');optionExplanations=q.optionExplanations.map(e=>string(e,'option explanation',2000,true));}
  return {id:q.id,stem:string(q.stem,'question stem',8000),options,correctAnswer,explanation:string(q.explanation,'explanation',12000),optionExplanations,subject:q.subject,topic,difficulty,conceptId:string(q.conceptId,'concept ID',160,true),image};
 });
 const meta={id,title,subjects:sub,topics:syllabus,startAt,endAt,durationMinutes,marking,count:questions.length};
 const result={meta,questions};if(Buffer.byteLength(JSON.stringify(result))>1500000)fail('Test upload exceeds 1.5 MB');return result;
}
function publicQuestions(questions){return questions.map(({id,stem,options,subject,topic,difficulty,image})=>({id,stem,options,subject,topic,difficulty,image}));}
function status(meta,attempt,now){if(attempt?.submittedAt)return 'completed';if(attempt)return now>=attempt.deadline?'ended':'in-progress';return now<meta.startAt?'upcoming':now+meta.durationMinutes*60000>meta.endAt?'missed':'active';}
function newAttempt(meta,now){if(status(meta,null,now)!=='active')fail('Test is not available to start');return {startedAt:now,deadline:Math.min(meta.endAt,now+meta.durationMinutes*60000),answers:{}};}
function recordAnswer(attempt,question,change,now){
 if(attempt.submittedAt||now>=attempt.deadline)fail('Attempt has ended');
 if(!question)fail('Unknown question');
 const prev=attempt.answers?.[question.id]||{},answer={...prev};
 if(Object.hasOwn(change,'selected')){const s=change.selected;if(s!==null)number(s,'selected option',0,question.options.length-1,true);if(prev.selected!==undefined&&prev.selected!==null&&prev.selected!==s)answer.changes=(prev.changes||0)+1; if(s===null)delete answer.selected;else answer.selected=s;}
 if(Object.hasOwn(change,'confidence')){if(change.confidence!==null&&!CONFIDENCE.includes(change.confidence))fail('Invalid confidence');if(change.confidence===null)delete answer.confidence;else answer.confidence=change.confidence;}
 if(Object.hasOwn(change,'marked')){if(typeof change.marked!=='boolean')fail('Invalid review flag');answer.marked=change.marked;}
 // This is voluntary, client-reported attention time, capped by elapsed server time.
 if(Object.hasOwn(change,'seconds'))answer.seconds=Math.max(prev.seconds||0,Math.min(number(change.seconds,'time spent',0,36000,true),Math.floor((now-attempt.startedAt)/1000)));
 return {...attempt,answers:{...attempt.answers,[question.id]:answer}};
}
function grade(meta,questions,attempt){
 const result={correct:0,incorrect:0,unattempted:0,score:0,maxScore:questions.length*meta.marking.correct,topicStats:{},subjectStats:{},difficultyStats:{},confidenceStats:{},flagged:0,changed:0};
 const add=(bucket,k,state,label)=>{const r=bucket[k]??={correct:0,incorrect:0,unattempted:0,...(label?{label}:{})};r[state]++;};
 for(const q of questions){const a=attempt.answers?.[q.id]||{};const state=a.selected===undefined||a.selected===null?'unattempted':a.selected===q.correctAnswer?'correct':'incorrect';
 result[state]++;result.score+=meta.marking[state];if(a.marked)result.flagged++;if(a.changes)result.changed++;
 // Group names as values in safe encoded keys; no user-controlled Firebase path.
 add(result.topicStats,'t_'+meta.topics.indexOf(q.topic),state,q.topic);add(result.subjectStats,q.subject,state);add(result.difficultyStats,q.difficulty,state);if(a.confidence)add(result.confidenceStats,a.confidence,state);
 }
 result.score=Math.round(result.score*100)/100;result.accuracy=result.correct+result.incorrect?Math.round(result.correct/(result.correct+result.incorrect)*10000)/100:null;return result;
}
function finish(meta,questions,attempt,now){if(attempt.submittedAt)return attempt;return {...attempt,submittedAt:Math.min(now,attempt.deadline),result:grade(meta,questions,attempt)};}
module.exports={SUBJECTS,REASONS,CONFIDENCE,key,validate,publicQuestions,status,newAttempt,recordAnswer,grade,finish};
