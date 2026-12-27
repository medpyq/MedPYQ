// Standard MedPYQ membership only. No privileged or experimental features.
export const TOUR_VERSION=2;
export const TOUR_STEPS=Object.freeze([
 {title:'Choose your exam',where:'Home · Exam selector',access:'Free'},
 {title:'Question of the Day',where:'Home · Daily question',access:'Free'},
 {title:'Subject and chapter QBank',where:'QBank · Choose a subject',access:'Pro'},
 {title:'Two views, one progress record',where:'QBank · View switch',access:'Pro'},
 {title:'Related questions (Teen Patti)',where:'QBank deck · Concept counter',access:'Pro'},
 {title:'Save, revise and resume',where:'QBank · Save and filters',access:'Pro'},
 {title:'Learn actively',where:'QBank · Question actions',access:'Pro'},
 {title:'Build a custom quiz',where:'QBank · Custom Quiz',access:'Pro'},
 {title:'Practice real exam papers',where:'Tests',access:'Free demo / Pro'},
 {title:'Review and track performance',where:'Tests · Analysis',access:'Free demo / Pro'},
 {title:'Active Recall',where:'Menu · Active Recall',access:'Pro'},
 {title:'Your account and membership',where:'Profile · Upgrade to Pro',access:'Free / Pro'}
]);
export const tourStorageKey=uid=>'medpyq_onboarding_v'+TOUR_VERSION+'_'+uid;
export const tourSeen=value=>value?.version===TOUR_VERSION&&value?.completed===true;
let assets;
function loadVisualAssets(){
 if(!assets)assets=Promise.all([
  import('./onboarding-visual.mjs?v=2'),
  new Promise((resolve,reject)=>{
   const link=document.createElement('link');link.rel='stylesheet';link.href='onboarding-visual.css?v=2';
   link.onload=resolve;link.onerror=()=>{link.remove();reject(Error('Unable to load visual styles'));};
   document.head.append(link);
  })
 ]).then(([visual])=>visual).catch(err=>{assets=null;throw err;});
 return assets;
}
export function createTour({dialog,read,write,currentUser,storage=localStorage,loadVisual=loadVisualAssets}){
 let index=0,stage=0,owner=null,serial=0,opening=0,returnFocus=null,visual=null,busy=false;
 const $=id=>dialog.querySelector('#'+id);
 function render(focus=false){
  const step=TOUR_STEPS[index],scene=visual?.getScene(index,stage);
  $('tour-count').textContent=(index+1)+' / '+TOUR_STEPS.length;
  $('tour-progress').value=index+1;
  $('tour-progress').max=TOUR_STEPS.length;
  $('tour-access').textContent=step.access;
  $('tour-title').textContent=step.title;
  $('tour-where').textContent=step.where;
  $('tour-body').textContent=scene?.instruction||(busy?'Loading visual preview…':'Could not load the visual guide. Retry or skip.');
  $('tour-stage').textContent=scene?(scene.result?'Result':('Tap '+(stage+1)+' of '+(visual.SCENES[index].length-1))):'';
  $('tour-preview').innerHTML=scene?.html||'<div class="vt-loading">Visual preview is not available yet.</div>';
  $('tour-preview').scrollTop=0;
  $('tour-back').disabled=!visual||(index===0&&stage===0);
  $('tour-next').disabled=busy;
  $('tour-next').textContent=!visual?'Retry':index===TOUR_STEPS.length-1?'Finish':'Next feature';
  if(scene&&focus){const target=$('tour-preview').querySelector?.('[data-tour-tap]');
    if(target){target.focus({preventScroll:true});target.scrollIntoView?.({block:'nearest',inline:'nearest'});}
    else $('tour-next').focus?.({preventScroll:true});}
 }
 function close(){
  opening++;busy=false;
  if(dialog.open)dialog.close();
  $('tour-preview').innerHTML='';
  returnFocus?.focus?.(); returnFocus=null;
 }
 function invalidate(){serial++;owner=null;close();}
 function save(){
  const uid=owner;if(!uid||currentUser()?.uid!==uid){invalidate();return;}
  const record={version:TOUR_VERSION,completed:true,completedAt:Date.now()};
  try{storage.setItem(tourStorageKey(uid),'1');}catch{}
  close();Promise.resolve().then(()=>write(uid,record)).catch(()=>{});
 }
 async function prepare(){
  const request=++opening;busy=true;render();
  try{
   const module=await loadVisual();
   if(request!==opening||!dialog.open||currentUser()?.uid!==owner)return;
   visual=module;busy=false;render(true);
  }catch{
   if(request!==opening||!dialog.open)return;
   busy=false;visual=null;render();
  }
 }
 function open(uid){
  if(currentUser()?.uid!==uid)return;
  owner=uid;index=0;stage=0;returnFocus=document.activeElement;
  if(!dialog.open)dialog.showModal();
  if(visual)render(true);else prepare();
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
 function advance(){
  if(!visual)return;
  const scenes=visual.SCENES[index];if(stage>=scenes.length-1)return;
  stage++;render(true);
 }
 $('tour-preview').onclick=event=>{if(event.target.closest?.('[data-tour-tap]'))advance();};
 $('tour-back').onclick=()=>{if(!visual)return;if(stage>0)stage--;else if(index>0){index--;stage=0;}render(true);};
 $('tour-next').onclick=()=>{if(!visual){if(!busy)prepare();return;}if(index===TOUR_STEPS.length-1)save();else{index++;stage=0;render(true);}};
 $('tour-skip').onclick=save;
 dialog.addEventListener('cancel',event=>{event.preventDefault();save();});
 return {maybeOpen,replay,invalidate};
}
