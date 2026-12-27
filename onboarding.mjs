// Standard MedPYQ membership only. No privileged or experimental features.
export const TOUR_VERSION=1;
export const TOUR_STEPS=Object.freeze([
 {icon:'fa-compass',title:'Choose your exam',where:'Home · Exam selector',access:'Free',body:'Switch between NEET-PG, INI-CET, FMGE and UPSC CMS using the top dropdown. Read the exam pattern and syllabus on Home, then tap Practice.'},
 {icon:'fa-calendar-day',title:'Question of the Day',where:'Home · Daily question',access:'Free',body:'Answer the daily MCQ, see the correct option and tap View Explanation. Come back daily to build your study streak.'},
 {icon:'fa-layer-group',title:'Subject and chapter QBank',where:'QBank · Choose a subject',access:'Pro',body:'Practice previous-year questions. Search keywords and filter by units, chapters, exam year, saved questions and attempt state. Select the filters that match your revision goal.'},
 {icon:'fa-list-check',title:'Two views, one progress record',where:'QBank · View switch',access:'Pro',body:'Use the table for fast browsing or switch to the question-by-question deck. Answer options, reveal explanations, navigate with Previous / Next or the navigator, adjust text size, show or hide table answers, and use the share icon to share a question.'},
 {icon:'fa-clone',title:'Related questions (Teen Patti)',where:'QBank deck · Concept counter',access:'Pro',body:'Tap the concept counter beside the question number to open its fanned deck of linked questions from the selected exam. Use the arrows to move between related questions when a concept has linked cards.'},
 {icon:'fa-bookmark',title:'Save, revise and resume',where:'QBank · Save and filters',access:'Pro',body:'Bookmark difficult questions and filter saved, correct, incorrect, unattempted, unseen, read or left questions. Resume a previous practice session or start fresh. Reset an answer when you want to retry it. Use Reset Progress carefully if you want to clear the selected practice progress.'},
 {icon:'fa-robot',title:'Learn actively',where:'QBank · Question actions',access:'Pro',body:'Copy a question prompt using Ask AI, then open ChatGPT if you want additional explanation. Use the comments area to discuss doubts or mnemonics, and report an incorrect answer, typo or missing content.'},
 {icon:'fa-bolt',title:'Build a custom quiz',where:'QBank · Custom Quiz',access:'Pro',body:'Choose one or more subjects, select mixed, unattempted or previously incorrect questions, and pick 10, 20, 40 or 100 questions to generate a focused test.'},
 {icon:'fa-clipboard-check',title:'Practice real exam papers',where:'Tests',access:'Free demo / Pro',body:'A registered free user can attempt the selected demo paper for each exam when published. Pro unlocks the available full papers and mock tests. Use the timer, question palette, mark for review, clear response, and save and next.'},
 {icon:'fa-chart-line',title:'Review and track performance',where:'Tests · Analysis',access:'Free demo / Pro',body:'After submitting, see scores and detailed explanations. Filter correct, incorrect or skipped questions, revisit past attempts and track accuracy and score progression, including subject-wise mastery. Full test practice requires Pro.'},
 {icon:'fa-brain',title:'Active Recall',where:'Menu · Active Recall',access:'Pro',body:'Review due or saved cards in the recall engine. Grade each card based on whether you were wrong, guessed or mastered it, and return when cards are due.'},
 {icon:'fa-user-circle',title:'Your account and membership',where:'Profile · Upgrade to Pro',access:'Free / Pro',body:'Your progress is tied to your account. Sign in on another device to access saved progress. Free registration does not unlock Pro; upgrade through the membership screen to enable the full QBank, tests and recall tools.'}
]);
export const tourStorageKey=uid=>'medpyq_onboarding_v'+TOUR_VERSION+'_'+uid;
export const tourSeen=value=>value?.version===TOUR_VERSION&&value?.completed===true;
export function createTour({dialog,read,write,currentUser,storage=localStorage}){
 let index=0,owner=null,serial=0,returnFocus=null;
 const $=id=>dialog.querySelector('#'+id);
 function render(){
  const step=TOUR_STEPS[index];
  $('tour-icon').className='fas '+step.icon;
  $('tour-count').textContent=(index+1)+' / '+TOUR_STEPS.length;
  $('tour-progress').value=index+1;
  $('tour-progress').max=TOUR_STEPS.length;
  $('tour-access').textContent=step.access;
  $('tour-title').textContent=step.title;
  $('tour-where').textContent=step.where;
  $('tour-body').textContent=step.body;
  $('tour-back').disabled=index===0;
  $('tour-next').textContent=index===TOUR_STEPS.length-1?'Finish':'Next';
 }
 function close(){
  if(dialog.open)dialog.close();
  returnFocus?.focus?.(); returnFocus=null;
 }
 function invalidate(){serial++;owner=null;close();}
 function save(){
  const uid=owner; if(!uid||currentUser()?.uid!==uid){invalidate();return;}
  const record={version:TOUR_VERSION,completed:true,completedAt:Date.now()};
  try{storage.setItem(tourStorageKey(uid),'1');}catch{}
  close();
  Promise.resolve().then(()=>write(uid,record)).catch(()=>{});
 }
 function open(uid){
  if(currentUser()?.uid!==uid)return;
  owner=uid;index=0;render();returnFocus=document.activeElement;
  if(!dialog.open)dialog.showModal();
 }
 async function maybeOpen(uid){
  const request=++serial;
  try{if(storage.getItem(tourStorageKey(uid))==='1')return;}catch{}
  let record;try{record=await read(uid);}catch{}
  if(request!==serial||currentUser()?.uid!==uid)return;
  if(tourSeen(record)){try{storage.setItem(tourStorageKey(uid),'1');}catch{}return;}
  open(uid);
 }
 function replay(){const uid=currentUser()?.uid;if(!uid)return;serial++;open(uid);}
 $('tour-back').onclick=()=>{if(index>0){index--;render();}};
 $('tour-next').onclick=()=>{if(index===TOUR_STEPS.length-1)save();else{index++;render();}};
 $('tour-skip').onclick=save;
 dialog.addEventListener('cancel',event=>{event.preventDefault();save();});
 return {maybeOpen,replay,invalidate};
}
