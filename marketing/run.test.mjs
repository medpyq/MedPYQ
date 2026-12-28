import test from 'node:test';
import assert from 'node:assert/strict';
import {todayIST,dayIndex,makePost,destinations,bufferInput,queueBuffer,sendTelegram} from './run.mjs';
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
