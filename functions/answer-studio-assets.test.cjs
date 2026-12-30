const {test}=require('node:test');const assert=require('node:assert/strict');
const {identity,planAsset,validateImage,findMedQuestion,uploadAsset}=require('./answer-studio-assets.cjs');
const med=identity({platform:'med',exam:'fmge',subject:'surgery',id:'F12'});
const prof=identity({platform:'prof',college:'deoghar',subject:'SURGERY',id:'DGT96'});
test('two distinct repositories and safe subject/chapter/topic paths',()=>{
const a=planAsset(med,'64. Hernia','Inguinal hernia'),b=planAsset(prof,'Hernia','Inguinal hernia');
assert.equal(a.repo,'medpyq/assets');assert.match(a.path,/^surgery\/64-hernia\/inguinal-hernia\//);
assert.equal(b.repo,'mbbsprofsprep/MBBS-PROFS-PREP');assert.match(b.path,/^assets\/surgery\/hernia\/inguinal-hernia\//);
assert.throws(()=>identity({platform:'med',exam:'../../',subject:'surgery',id:'F12'}));
});
test('same stable replacement URL, across Med subject copies, cannot replace another question or repo',()=>{
const a=planAsset(med,'Hernia','inguinal');assert.equal(planAsset(med,'Changed','New',a.url).url,a.url);
assert.equal(planAsset({...med,subject:'anatomy'},'Changed','New',a.url).url,a.url);
assert.throws(()=>planAsset(prof,'Hernia','',a.url));assert.throws(()=>planAsset({...med,id:'F13'},'Hernia','',a.url));assert.throws(()=>planAsset(med,'','',a.url.replace('surgery','../bad')));
});
test('reject fake or oversized image; match exact canonical or legacy id, not duplicate',()=>{
assert.throws(()=>validateImage(Buffer.from('<svg onload=evil>').toString('base64')));
const b=Buffer.alloc(20);b.write('RIFF');b.writeUInt32LE(12,4);b.write('WEBPVP8 ',8);assert.equal(validateImage(b.toString('base64')),b.toString('base64'));
const a={q:'F12',legacy_qid:'FMGE2026-JAN-Q12',stem:'question'};assert.equal(findMedQuestion({a},a.legacy_qid),a);assert.equal(findMedQuestion({a,b:a},'F12'),null);
});
test('replacement uses latest SHA, canonical URL stays unchanged; CDN purge requested',async()=>{
const a=planAsset(med,'Hernia','inguinal');const p=planAsset(med,'Hernia','inguinal',a.url);let calls=[];
const stub=async(u,opts)=>{calls.push([u,opts]);return {ok:true,status:200,json:async()=>({sha:'a'.repeat(40),commit:{sha:'b'.repeat(40)}})}};
const r=await uploadAsset(p,'image','token',stub);assert.equal(JSON.parse(calls[1][1].body).sha,'a'.repeat(40));assert.equal(r.url,a.url);assert.ok(r.previewUrl.includes('@'+'b'.repeat(40)));assert.ok(calls[2][0].startsWith('https://purge.jsdelivr.net/'));
});
test('no overwrite if new asset already exists',async()=>{await assert.rejects(uploadAsset(planAsset(med,'Hernia','inguinal'),'x','token',async()=>({status:200,ok:true})),/not available/);});
