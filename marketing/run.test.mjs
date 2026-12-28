import test from 'node:test';
import assert from 'node:assert/strict';
import {campaignDate,liveEvent,todayIST,dayIndex,makePost,destinations,bufferInput,queueBuffer,sendTelegram} from './run.mjs';
test('IST date and strict campaign bounds',()=>{
 assert.equal(todayIST(new Date('2026-12-28T19:00:00Z')),'2026-12-29');
 assert.equal(dayIndex('2026-12-29','2027-01-01'),3);
 assert.throws(()=>dayIndex('2026-02-30','2026-03-01'));
 assert.equal(makePost(-1,'telegram'),null);
 assert.equal(makePost(30,'telegram'),null);
 const titles=new Set(Array.from({length:30},(_,i)=>makePost(i,'telegram').title));
 assert.equal(titles.size,30);
});
test('per-channel content and explicit destination validation',()=>{
 assert.match(makePost(0,'telegram').text,/utm_source=telegram/);
 assert.match(makePost(0,'instagram').text,/link in bio/);
 assert.throws(()=>destinations({}));
 assert.throws(()=>destinations({TELEGRAM_CHANNEL_ID:'123',TELEGRAM_BOT_TOKEN:'test'}));
 assert.throws(()=>destinations({BUFFER_FACEBOOK_CHANNEL_ID:'abc'}));
 assert.throws(()=>destinations({BUFFER_FACEBOOK_CHANNEL_ID:'abc',BUFFER_YOUTUBE_CHANNEL_ID:'abc'}));
 assert.equal(destinations({TELEGRAM_CHANNEL_ID:'@medpyq',TELEGRAM_BOT_TOKEN:'test'}).telegram,'@medpyq');
});
test('Buffer metadata and API failure handling',async()=>{
 const post=makePost(0,'youtube');
 assert.equal(bufferInput('youtube','channel',post,'asset').metadata.youtube.categoryId,'27');
 assert.equal(bufferInput('instagram','channel',post,'asset').metadata.instagram.type,'reel');
 assert.equal(bufferInput('facebook','channel',post,'asset').mode,'addToQueue');
 const mock=async (url,opts)=>{
  assert.equal(url,'https://api.buffer.com');
  const data=JSON.parse(opts.body);
  assert.equal(data.variables.input.assets[0].video.id,'asset');
  return {ok:true,json:async()=>({data:{createPost:{post:{id:'post'}}}})};
 };
 await queueBuffer({service:'youtube',id:'channel'},post,'asset',{BUFFER_API_KEY:'fake'},mock);
 await assert.rejects(queueBuffer({service:'youtube',id:'channel'},post,'asset',{},async()=>({ok:true,json:async()=>({data:{createPost:{message:'secret'}}})})),/declined/);
});
test('Telegram sends only specified channel, never exposes token on failure',async()=>{
 await sendTelegram('@medpyq',makePost(0,'telegram'),{TELEGRAM_BOT_TOKEN:'fake'},async(url,opts)=>{
  assert.equal(JSON.parse(opts.body).chat_id,'@medpyq');
  return {ok:true,json:async()=>({ok:true,result:{message_id:1}})};
 });
 await assert.rejects(sendTelegram('@medpyq',makePost(0,'telegram'),{TELEGRAM_BOT_TOKEN:'fake'},async()=>{throw Error('fake')}),e=>!e.message.includes('fake'));
});

test('manual immediate posting is only first-day explicit main dispatch and first attempt',()=>{
 const env={GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',MARKETING_PUBLISH_FIRST_NOW:'true'};
 assert.equal(liveEvent(env,0),true);
 assert.equal(liveEvent(env,1),false);
 assert.equal(liveEvent({...env,MARKETING_PUBLISH_FIRST_NOW:'false'},0),false);
 assert.equal(liveEvent({...env,GITHUB_RUN_ATTEMPT:'2'},0),false);
 assert.equal(liveEvent({...env,GITHUB_REF:'refs/heads/other'},0),false);
 assert.equal(liveEvent({...env,GITHUB_EVENT_NAME:'pull_request'},0),false);
 assert.equal(bufferInput('instagram','ch',makePost(0,'instagram'),'asset','shareNow').mode,'shareNow');
});

test('early manual post reserves original first campaign date',()=>{
 const env={GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',MARKETING_PUBLISH_FIRST_NOW:'true',MARKETING_START_DATE:'2026-12-29'};
 assert.equal(campaignDate(env,'2026-12-28'),'2026-12-29');
 assert.equal(campaignDate({...env,MARKETING_PUBLISH_FIRST_NOW:'false'},'2026-12-28'),'2026-12-28');
 assert.equal(campaignDate({...env,GITHUB_EVENT_NAME:'schedule'},'2026-12-28'),'2026-12-28');
 assert.equal(campaignDate(env,'2026-12-27'),'2026-12-27');
});

test('campaign has the requested medical content mix and source-linked answer reveals',()=>{
 const types={};
 for(let i=0;i<30;i++){
   const p=makePost(i,'telegram');
   types[p.type]=(types[p.type]||0)+1;
   assert.ok(p.title && p.tip && p.action);
   if(p.type==='mcq'){
     assert.match(p.tip, /\nA\..*\nB\..*\nC\..*\nD\./);
     assert.match(p.action,/^[A-D]\./);
   }
   if(['mcq','concept'].includes(p.type)){
     assert.match(p.source,/^https:\/\/(www\.ncbi\.nlm\.nih\.gov|openstax\.org)\//);
     assert.ok(p.text.includes(p.source));
   }
 }
 assert.deepEqual(types,{strategy:3,mcq:12,feature:6,concept:7,promotion:2});
 assert.equal(makePost(1,'youtube').title,'Wrist drop: which nerve?');
});

test('second campaign post may be published before campaign begins with explicit input only',()=>{
 const env={GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',MARKETING_PUBLISH_SECOND_NOW:'true',MARKETING_START_DATE:'2026-12-29'};
 assert.equal(liveEvent(env,1),true);
 assert.equal(liveEvent(env,0),false);
 assert.equal(liveEvent({...env,MARKETING_PUBLISH_FIRST_NOW:'true'},1),false);
 assert.equal(liveEvent({...env,GITHUB_RUN_ATTEMPT:'2'},1),false);
 assert.equal(campaignDate(env,'2026-12-28'),'2026-12-30');
 assert.equal(campaignDate(env,'2026-12-27'),'2026-12-27');
 assert.equal(campaignDate(env,'2026-12-31'),'2026-12-31');
});
