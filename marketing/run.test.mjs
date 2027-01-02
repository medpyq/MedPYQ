import test from 'node:test';
import assert from 'node:assert/strict';
import {todayIST,dayIndex,makePost,destinations,bufferInput,queueBuffer,sendTelegram,liveEvent,verifyLiveQuiz,render,campaignDate,youtubeSchedulingType,deliverDestinations} from './run.mjs';
import {validatePool,rankQuestions,balanceQuestions,balancedBatch,nextSlots,validPublicExplanation} from '../approved-quiz.mjs';
// Synthetic fixture only. Never added to the real published pool.
const q={approved:true,date:'2026-12-31',id:'fixture-1',subject:'anatomy',stem:'Which option is correct in this synthetic test?',options:['Alpha','Bravo','Charlie','Delta'],answer:2,explanation:'Fixture answer explanation; never publish.',appearances:[{exam:'neet-pg',paper:'2025'}]};
const pool={version:1,questions:[q]};
test('IST schedule and monthly cap; manual runs are preview-only',()=>{
 assert.equal(todayIST(new Date('2026-12-28T19:00:00Z')),'2026-12-29');
 assert.equal(dayIndex('2026-12-29','2027-01-01'),3);
 assert.throws(()=>dayIndex('2026-02-30','2026-03-01'));
 const slots=nextSlots('2026-12-29',21);assert.equal(slots[0],'2026-12-31');assert.equal(slots.filter(d=>d.startsWith('2027-01')).length,10);assert.equal(slots.filter(d=>d.startsWith('2027-02')).length,10);
 const env={GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'schedule',GITHUB_RUN_ATTEMPT:'1'};
 assert.equal(liveEvent(env),true);assert.equal(liveEvent({...env,GITHUB_EVENT_NAME:'workflow_dispatch'}),false);assert.equal(liveEvent({...env,GITHUB_RUN_ATTEMPT:'2'}),false);
});
test('empty or malformed pool cannot publish; no random fallback',()=>{
 assert.equal(makePost(q.date,'youtube',{version:1,questions:[]}),null);
 assert.equal(makePost('2027-01-01','youtube',pool),null);
 for(const bad of [{...q,approved:false},{...q,appearances:[]},{...q,appearances:[{exam:'fmge',paper:'Unknown'}]},{...q,answer:4},{...q,stem:'<script>'},{...q,date:'2027-01-02'}])assert.throws(()=>validatePool({version:1,questions:[bad]}));
 assert.throws(()=>validatePool({version:1,questions:[q,{...q,date:'2027-01-01'}]}));
});
test('social posts contain source and question but no answer reveal',()=>{
 for(const channel of ['instagram','youtube','telegram']){
  const p=makePost(q.date,channel,pool);assert.match(p.text,/NEET-PG · 2025/);assert.match(p.text,/MedPYQ Pro/);assert.doesNotMatch(p.text,/Plus|Fixture answer explanation|Correct answer|Answer reveal/i);assert.doesNotMatch(p.tip,/Fixture answer explanation/);assert.equal(p.poll.correct_option_ids[0],2);
 }
});
test('source recurrence only across distinct verified papers; subject balance',()=>{
 const other={...q,id:'fixture-2',appearances:[{exam:'inicet',paper:'2024 May'}]};
 const ranked=rankQuestions([q,q,other]);assert.equal(ranked.length,1);assert.equal(ranked[0].appearances.length,2);assert.equal(balanceQuestions([q,{...q,subject:'medicine'}],'anatomy')[0].subject,'medicine');
});
test('public notes must be fresh, short and nonempty',()=>{assert.equal(validPublicExplanation('Fresh teaching summary.','Premium explanation.'),true);assert.equal(validPublicExplanation('Premium explanation.','Premium explanation.'),false);assert.equal(validPublicExplanation('',q.explanation),false);assert.equal(validPublicExplanation('x'.repeat(201),q.explanation),false);});
test('balanced recommendation and future preview are safe',()=>{
 const rows=rankQuestions([q,{...q,id:'second',subject:'medicine',stem:'Other synthetic stem',appearances:[{exam:'inicet',paper:'2025 May'}]}]);
 const chosen=balancedBatch(rows,2,[q]);assert.equal(chosen.length,1);assert.equal(chosen[0].subject,'medicine');
 assert.equal(campaignDate({GITHUB_EVENT_NAME:'workflow_dispatch',MARKETING_PREVIEW_DATE:'2027-01-04'},q.date),'2027-01-04');
 assert.equal(campaignDate({GITHUB_EVENT_NAME:'schedule',MARKETING_PREVIEW_DATE:'2027-01-04'},q.date),q.date);
 assert.throws(()=>campaignDate({GITHUB_EVENT_NAME:'workflow_dispatch',MARKETING_PREVIEW_DATE:'2027-02-31'},q.date));
});
test('live quiz exact match required before publication',async()=>{
 const mock=async(url)=>url.includes('quiz.html')?{ok:true,text:async()=>'<script src="approved-quiz.mjs">'}:{ok:true,json:async()=>pool};
 await verifyLiveQuiz(q.date,pool,mock);
 await assert.rejects(verifyLiveQuiz(q.date,pool,async()=>({ok:false})),/not deployed/);
 await assert.rejects(verifyLiveQuiz(q.date,pool,async url=>url.includes('quiz.html')?mock(url):{ok:true,json:async()=>({version:1,questions:[]})}),/differs/);
});
test('native Telegram quiz: exact answer index and answer-free followup',async()=>{
 const p=makePost(q.date,'telegram',pool);let calls=0;
 await sendTelegram('@medpyq',p,{TELEGRAM_BOT_TOKEN:'fake'},async(url,opts)=>{
  calls++;const body=JSON.parse(opts.body);assert.equal(body.chat_id,'@medpyq');
  if(calls===1){assert.match(url,/sendPoll$/);assert.equal(body.type,'quiz');assert.deepEqual(body.correct_option_ids,[2]);assert.equal(body.is_anonymous,true);}
  else{assert.match(url,/sendMessage$/);assert.doesNotMatch(body.text,/Fixture answer explanation/);assert.match(body.text,/utm_source=telegram/);}
  return {ok:true,json:async()=>({ok:true,result:{message_id:calls}})};
 });assert.equal(calls,2);
 await assert.rejects(sendTelegram('@medpyq',p,{TELEGRAM_BOT_TOKEN:'fake'},async()=>{throw Error('fake')}),e=>!e.message.includes('fake'));
});
test('destination guard and Buffer queue metadata',async()=>{
 assert.throws(()=>destinations({}));assert.throws(()=>destinations({TELEGRAM_CHANNEL_ID:'123',TELEGRAM_BOT_TOKEN:'test'}));assert.throws(()=>destinations({BUFFER_FACEBOOK_CHANNEL_ID:'abc'}));
 assert.equal(destinations({TELEGRAM_CHANNEL_ID:'@medpyq',TELEGRAM_BOT_TOKEN:'test'}).telegram,'@medpyq');
 const post=makePost(q.date,'youtube',pool);assert.equal(bufferInput('youtube','channel',post,'asset').metadata.youtube.categoryId,'27');assert.equal(bufferInput('instagram','channel',post,'asset').metadata.instagram.type,'reel');
 await queueBuffer({service:'youtube',id:'channel'},post,'asset',{BUFFER_API_KEY:'fake'},async(url,opts)=>{assert.equal(url,'https://api.buffer.com');assert.equal(JSON.parse(opts.body).variables.input.assets[0].video.id,'asset');return {ok:true,json:async()=>({data:{createPost:{post:{id:'test'}}}})};});
 await assert.rejects(queueBuffer({service:'youtube',id:'channel'},post,'asset',{},async()=>({ok:true,json:async()=>({data:{createPost:{message:'secret'}}})})),/declined/);
});
if(process.env.RENDER_TEST==='1')test('render fixture video (not a publication)',async()=>render(makePost(q.date,'instagram',pool)));

test('YouTube uses Notify Me by default; automatic override is explicit and other channels remain automatic',async()=>{
 const post=makePost(q.date,'youtube',pool);
 assert.equal(youtubeSchedulingType({}),'notification');
 assert.equal(youtubeSchedulingType({BUFFER_YOUTUBE_SCHEDULING_TYPE:''}),'notification');
 assert.equal(youtubeSchedulingType({BUFFER_YOUTUBE_SCHEDULING_TYPE:'automatic'}),'automatic');
 assert.throws(()=>youtubeSchedulingType({BUFFER_YOUTUBE_SCHEDULING_TYPE:'invalid'}));
 assert.equal(bufferInput('youtube','channel',post,'asset').schedulingType,'notification');
 assert.equal(bufferInput('instagram','channel',post,'asset').schedulingType,'automatic');
 assert.equal(bufferInput('facebook','channel',post,'asset').schedulingType,'automatic');
 for(const [env,expected] of [[{},'notification'],[{BUFFER_YOUTUBE_SCHEDULING_TYPE:'automatic'},'automatic']]){
  const result=await queueBuffer({service:'youtube',id:'channel'},post,'asset',env,async(_url,opts)=>{
   const input=JSON.parse(opts.body).variables.input;
   assert.equal(input.schedulingType,expected);assert.equal(input.mode,'addToQueue');
   return {ok:true,json:async()=>({data:{createPost:{post:{id:'fixture'}}}})};
  });
  assert.equal(result.schedulingType,expected);
 }
});
test('destination failure is isolated, other channels continue and notification is not labeled published',async()=>{
 const calls=[],logger={log(){},error(){}};
 const config={buffer:[{service:'youtube',id:'y'},{service:'instagram',id:'i'},{service:'facebook',id:'f'}],telegram:'@medpyq'};
 const results=await deliverDestinations(config,q.date,{},{
  logger,postFor:(_date,service)=>makePost(q.date,service,pool),uploadVideo:async()=>{calls.push('upload');return 'asset';},
  queue:async d=>{calls.push(d.service);if(d.service==='youtube')throw Error('fixture secret');return {schedulingType:'automatic',mode:'addToQueue'};},
  send:async()=>calls.push('telegram')
 });
 assert.deepEqual(calls,['upload','youtube','instagram','facebook','telegram']);
 assert.deepEqual(results,[{service:'youtube',status:'failed'},{service:'instagram',status:'queued'},{service:'facebook',status:'queued'},{service:'telegram',status:'sent'}]);
 const notify=await deliverDestinations({buffer:[config.buffer[0]]},q.date,{},{
  logger,postFor:()=>makePost(q.date,'youtube',pool),uploadVideo:async()=>'asset',queue:async()=>({schedulingType:'notification',mode:'addToQueue'})
 });assert.deepEqual(notify,[{service:'youtube',status:'notification queued'}]);
 const uploadFailure=await deliverDestinations(config,q.date,{},{
  logger,postFor:()=>makePost(q.date,'telegram',pool),uploadVideo:async()=>{throw Error('fixture');},send:async()=>{}
 });assert.deepEqual(uploadFailure.map(r=>r.status),['failed','failed','failed','sent']);
});
