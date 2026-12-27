import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTour,TOUR_STEPS,tourStorageKey} from './onboarding.mjs';
const fake=()=>{
 const elements=new Map(),dialog={open:false,querySelector:id=>{if(!elements.has(id))elements.set(id,{});return elements.get(id);},showModal(){this.open=true;},close(){this.open=false;},addEventListener(){}};
 globalThis.document={activeElement:{focus(){}}};
 return {dialog,elements};
};
test('tour is account-specific, supports replay, saves completion and ignores stale reads',async()=>{
 const {dialog,elements}=fake(),storageMap=new Map(),saved=new Map();
 const storage={getItem:k=>storageMap.get(k),setItem:(k,v)=>storageMap.set(k,v)};
 let user={uid:'free'};
 const tour=createTour({dialog,currentUser:()=>user,storage,read:async uid=>saved.get(uid),write:async(uid,r)=>saved.set(uid,r)});
 await tour.maybeOpen('free');assert.equal(dialog.open,true);
 assert.equal(elements.get('#tour-title').textContent,TOUR_STEPS[0].title);
 for(let i=0;i<TOUR_STEPS.length-1;i++)elements.get('#tour-next').onclick();
 assert.equal(elements.get('#tour-next').textContent,'Finish');
 elements.get('#tour-next').onclick();await Promise.resolve();await Promise.resolve();
 assert.equal(dialog.open,false);assert.equal(storageMap.get(tourStorageKey('free')),'1');assert.equal(saved.get('free').completed,true);
 await tour.maybeOpen('free');assert.equal(dialog.open,false);
 tour.replay();assert.equal(dialog.open,true);tour.invalidate();assert.equal(dialog.open,false);
 user={uid:'other'};await tour.maybeOpen('other');assert.equal(dialog.open,true);tour.invalidate();
 let resolve;const delayed=createTour({dialog,currentUser:()=>user,storage,read:()=>new Promise(r=>resolve=r),write:()=>{}});
 const pending=delayed.maybeOpen('other');user={uid:'third'};delayed.invalidate();resolve(null);await pending;assert.equal(dialog.open,false);
});
test('tour lists only standard features and differentiates free and paid',()=>{
 assert.ok(TOUR_STEPS.some(s=>s.access==='Free'));
 assert.ok(TOUR_STEPS.some(s=>s.access==='Pro'));
 assert.ok(TOUR_STEPS.some(s=>s.access==='Free demo / Pro'));
 assert.ok(TOUR_STEPS.every(s=>!/(combined study|admin|\bplus\b)/i.test(s.title+' '+s.body)));
});
