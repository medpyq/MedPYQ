'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {createHash}=require('node:crypto');
const {scanPage,uploadFigure}=require('./paper-studio.cjs');
const bytes=Buffer.alloc(24);bytes.write('RIFF');bytes.writeUInt32LE(16,4);bytes.write('WEBPVP8 ',8);
const content=bytes.toString('base64'),paperId='studio-fmge-2027-january-part-1',sha='a'.repeat(40);
const response=(status,value)=>({status,ok:status<300,json:async()=>value});
test('figure upload uses fixed repository and pinned immutable URL, not user path',async()=>{
 let requests=[];
 const result=await uploadFigure({paperId,number:1,content,rights:true},'test-secret',async(url,opts)=>{
  requests.push([url,opts.method]);return opts.method==='PUT'?response(201,{commit:{sha}}):response(404,{});
 });
 assert.equal(requests.length,2);assert.match(requests[0][0],/^https:\/\/api.github.com\/repos\/medpyq\/assets\/contents\/papers\//);
 assert.match(result.url,new RegExp('@'+sha+'/papers/'+paperId+'/q-1-'));
 await assert.rejects(uploadFigure({paperId:'../other',number:1,content,rights:true},'secret'));
 await assert.rejects(uploadFigure({paperId,number:1,content,rights:false},'secret'));
});
test('retry validates stored blob hash and does not overwrite',async()=>{
 let n=0;const blob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 const result=await uploadFigure({paperId,number:1,content,rights:true},'test-secret',async(url,opts)=>{assert.notEqual(opts.method,'PUT');n++;return n===2?response(200,{object:{sha}}):response(200,{sha:blob});});
 assert.equal(n,3);assert.ok(result.url.includes('@'+sha));
});
test('scanner validates inputs and returns only complete JSON output',async()=>{
 const image=Buffer.from([255,216,255,0,1,2,3,4]).toString('base64');
 const data={prompt:'Extract test question',image,rights:true};
 const result=await scanPage(data,'fake-key',async(url,opts)=>{
  assert.ok(url.includes('generativelanguage.googleapis.com'));assert.equal(opts.headers['x-goog-api-key'],'fake-key');
  return response(200,{candidates:[{finishReason:'STOP',content:{parts:[{text:'{"questions":[]}'}]}}]});
 });
 assert.deepEqual(result,{questions:[]});
 await assert.rejects(scanPage({...data,rights:false},'fake-key'));
 await assert.rejects(scanPage(data,'fake-key',async()=>response(200,{candidates:[{finishReason:'MAX_TOKENS'}]})));
});
