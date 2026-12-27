import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTour,TOUR_STEPS,tourStorageKey,TOUR_VERSION,tourSeen} from './onboarding.mjs';
import * as visual from './onboarding-visual.mjs';
const fake=()=>{
 const elements=new Map(),dialog={open:false,querySelector:id=>{if(!elements.has(id))elements.set(id,{});return elements.get(id);},showModal(){this.open=true;},close(){this.open=false;},addEventListener(){}};
 globalThis.document={activeElement:{focus(){}}};
 return {dialog,elements};
};
const flush=async()=>{await Promise.resolve();await Promise.resolve();};
test('visual assets lazy-load only for first time or replay; taps advance local screens and account completion persists',async()=>{
 const {dialog,elements}=fake(),storageMap=new Map(),saved=new Map(),storage={getItem:k=>storageMap.get(k),setItem:(k,v)=>storageMap.set(k,v)};
 let user={uid:'free'},loads=0;
 const tour=createTour({dialog,currentUser:()=>user,storage,read:async uid=>saved.get(uid),write:async(uid,r)=>saved.set(uid,r),loadVisual:async()=>{loads++;return visual}});
 assert.equal(loads,0);
 await tour.maybeOpen('free');await flush();assert.equal(dialog.open,true);assert.equal(loads,1);
 assert.equal(elements.get('#tour-title').textContent,TOUR_STEPS[0].title);
 assert.match(elements.get('#tour-preview').innerHTML,/NEET-PG/);
 elements.get('#tour-preview').onclick({target:{closest:()=>true}});
 assert.match(elements.get('#tour-body').textContent,/Try FMGE/);
 elements.get('#tour-preview').onclick({target:{closest:()=>true}});
 assert.match(elements.get('#tour-preview').innerHTML,/Exam switched to FMGE/);
 elements.get('#tour-back').onclick();assert.match(elements.get('#tour-body').textContent,/Try FMGE/);
 for(let i=0;i<TOUR_STEPS.length-1;i++)elements.get('#tour-next').onclick();
 assert.equal(elements.get('#tour-next').textContent,'Finish');
 elements.get('#tour-next').onclick();await flush();
 assert.equal(dialog.open,false);assert.equal(elements.get('#tour-preview').innerHTML,'');assert.equal(storageMap.get(tourStorageKey('free')),'1');assert.equal(saved.get('free').version,2);
 await tour.maybeOpen('free');assert.equal(dialog.open,false);assert.equal(loads,1);
 tour.replay();assert.equal(dialog.open,true);assert.equal(loads,1);tour.invalidate();assert.equal(dialog.open,false);
 user={uid:'other'};await tour.maybeOpen('other');assert.equal(dialog.open,true);tour.invalidate();
});
test('one accessible target per interactive scene, no target in result, no external actions',()=>{
 assert.equal(visual.SCENES.length,TOUR_STEPS.length);
 assert.ok(visual.SCENES.flat().length>45);
 for(const steps of visual.SCENES){
  assert.ok(steps.length>=3&&steps.at(-1).result);
  for(const [i,scene] of steps.entries()){
   assert.equal((scene.html.match(/data-tour-tap/g)||[]).length,i===steps.length-1?0:1);
   assert.equal((scene.html.match(/<button /g)||[]).length,i===steps.length-1?0:1);
   assert.ok(!/<script|<iframe|<form|\b(?:href|src|onclick)\s*=/i.test(scene.html));
   assert.ok(scene.instruction.length>10);
  }
 }
 assert.equal(TOUR_VERSION,2);assert.equal(tourSeen({version:1,completed:true}),false);
 assert.ok(TOUR_STEPS.every(s=>!/(combined study|admin|\bplus\b)/i.test(s.title+' '+s.where)));
});
test('asset failure can retry and stale reads cannot reopen after logout',async()=>{
 const {dialog,elements}=fake(),storage={getItem:()=>null,setItem(){}};
 let user={uid:'free'},tries=0;
 const tour=createTour({dialog,currentUser:()=>user,storage,read:async()=>null,write:()=>{},loadVisual:async()=>{if(!tries++)throw Error('offline');return visual;}});
 await tour.maybeOpen('free');await flush();assert.equal(elements.get('#tour-next').textContent,'Retry');
 elements.get('#tour-next').onclick();await flush();assert.match(elements.get('#tour-preview').innerHTML,/NEET-PG/);tour.invalidate();
 let resolve;const delayed=createTour({dialog,currentUser:()=>user,storage,read:()=>new Promise(r=>resolve=r),write:()=>{},loadVisual:async()=>visual});
 const pending=delayed.maybeOpen('free');user=null;delayed.invalidate();resolve(null);await pending;assert.equal(dialog.open,false);
});
