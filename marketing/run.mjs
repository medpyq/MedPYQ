import fs from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve('marketing-output');
import {questionFor,validatePool,paperLabel} from '../approved-quiz.mjs';
import {creativeLayout,cleanText,captionFor} from '../marketing-creative.mjs';
const campaign = JSON.parse(await fs.readFile(path.join(root, '../approved-quizzes.json'), 'utf8'));
validatePool(campaign);
export const todayIST = (now = new Date()) => new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
function validDate(date) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date || '') && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date;
}
// Manual runs are preview-only. Scheduled main runs publish once.
export function liveEvent(env) {
 return env.GITHUB_RUN_ATTEMPT==='1' && env.GITHUB_REF==='refs/heads/main' && env.GITHUB_EVENT_NAME==='schedule';
}
export function dayIndex(start, today) {
  if (!validDate(start) || !validDate(today)) throw Error('Invalid campaign start or current date (YYYY-MM-DD).');
  return (Date.parse(today) - Date.parse(start)) / 86400000;
}
export function makePost(date, channel, pool=campaign) {
 const q=questionFor(pool,date);if(!q)return null;
 const title=paperLabel(q.appearances[0]);
 const url=new URL('https://www.medpyq.com/quiz.html');
 url.search=new URLSearchParams({d:date,utm_source:channel,utm_medium:'organic_social',utm_campaign:'pyq_challenge'});
 const tip=q.stem+'\n'+q.options.map((o,i)=>String.fromCharCode(65+i)+'. '+o).join('\n');
 const cta=channel==='instagram'||channel==='youtube'?'Open medpyq.com/quiz and choose '+date+' to submit your answer.':'Submit your answer: '+url;
 const source=q.appearances.map(paperLabel).join(' • ');
 return {title,tip,stem:q.stem,options:q.options,action:cta,type:'mcq',source,date,subject:q.subject,text:captionFor({title,source,subject:q.subject,date,stem:q.stem,options:q.options},channel),poll:{question:(title+' — '+q.stem).length<=300?title+' — '+q.stem:q.stem,options:q.options.map(text=>({text})),correct_option_ids:[q.answer],explanation:q.explanation.length<=200?q.explanation:'Detailed explanation: medpyq.com/quiz (select '+date+').'}};
}
export function destinations(env) {
  const buffer = ['instagram','facebook','youtube'].filter(s=>env['BUFFER_'+s.toUpperCase()+'_CHANNEL_ID']).map(s=>({service:s,id:env['BUFFER_'+s.toUpperCase()+'_CHANNEL_ID']}));
  if (new Set(buffer.map(x=>x.id)).size !== buffer.length) throw Error('Duplicate Buffer channels configured.');
  const telegram = env.TELEGRAM_CHANNEL_ID;
  if (telegram && !/^(@[A-Za-z0-9_]{5,}|-100\d+)$/.test(telegram)) throw Error('Telegram destination must be a channel username or channel ID.');
  if (buffer.length && (!env.BUFFER_API_KEY || !env.BUFFER_ORGANIZATION_ID)) throw Error('Buffer credentials missing.');
  if (telegram && !env.TELEGRAM_BOT_TOKEN) throw Error('Telegram token missing.');
  if (!buffer.length && !telegram) throw Error('No authorized publishing destinations configured.');
  return {buffer,telegram};
}
export const VIDEO_SECONDS=24;
export async function renderCard(post,outputDir=out) {
  await fs.mkdir(outputDir,{recursive:true});
  const layout=creativeLayout(post);
  const font='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
  const bold='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
  const filters=[];
  for(const [i,item] of layout.items.entries()){
    const color='0x'+item.color.slice(1);
    if(item.kind==='box'){filters.push(`drawbox=x=${item.x}:y=${item.y}:w=${item.w}:h=${item.h}:color=${color}:t=fill`);continue;}
    const name='creative-line-'+i+'.txt';
    // Render one logical line at a time; drawtext cannot display stray line break glyphs.
    await fs.writeFile(path.join(outputDir,name),cleanText(item.text),'utf8');
    filters.push(`drawtext=fontfile=${item.bold?bold:font}:textfile=${name}:fontsize=${item.size}:fontcolor=${color}:x=${item.x}:y=${item.y}:expansion=none`);
  }
  const result=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','color=c=0x0b1d36:s=1080x1920:r=1:d=1','-vf',filters.join(','),'-frames:v','1','-q:v','2','-threads','1','card.jpg'],{cwd:outputDir,stdio:'inherit'});
  if(result.status!==0)throw Error('Card rendering failed.');
  return path.join(outputDir,'card.jpg');
}
export async function render(post) {
  await renderCard(post);
  // Preserve the existing repository-provided audio and video duration; no new music.
  const music=path.join(root,'medpyq-music.mp3');
  const result=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-loop','1','-framerate','25','-i','card.jpg','-i',music,'-vf','fade=t=in:st=0:d=0.25','-af','volume=0.85,afade=t=in:st=0:d=0.25,afade=t=out:st=22.7:d=1.3','-c:v','libx264','-threads','2','-preset','fast','-crf','24','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-t',String(VIDEO_SECONDS),'-movflags','+faststart','short.mp4'],{cwd:out,stdio:'inherit'});
  if(result.status!==0)throw Error('Video rendering failed.');
}
async function request(url,options,label,fetcher=fetch) {
  let response;
  try {response=await fetcher(url,{...options,redirect:'error',signal:AbortSignal.timeout(120000)});} catch {throw Error(label+' request failed; do not automatically retry.');}
  if (!response.ok) throw Error(label+' HTTP '+response.status+'; inspect service dashboard.');
  try {return await response.json();} catch {throw Error(label+' returned invalid JSON.');}
}
export async function graph(query,variables,env,fetcher=fetch) {
  const result=await request('https://api.buffer.com',{method:'POST',headers:{authorization:'Bearer '+env.BUFFER_API_KEY,'content-type':'application/json'},body:JSON.stringify({query,variables})},'Buffer',fetcher);
  if(result.errors?.length || !result.data) throw Error('Buffer GraphQL rejected request; inspect configuration.');
  return result.data;
}
async function upload(env) {
  const bytes=await fs.readFile(path.join(out,'short.mp4'));
  if(bytes.length>99*1024*1024) throw Error('Video exceeds single-upload capacity.');
  const enc=s=>Buffer.from(s).toString('base64');
  const asset=await request('https://uploads.buffer.com/uploads',{method:'POST',headers:{authorization:'Bearer '+env.BUFFER_API_KEY,'Tus-Resumable':'1.0.0','Content-Type':'application/offset+octet-stream','Upload-Length':String(bytes.length),'Upload-Metadata':'filename '+enc('medpyq-short.mp4')+',organizationId '+enc(env.BUFFER_ORGANIZATION_ID)},body:bytes},'Buffer media');
  if(!asset.id || asset.status!=='ready' || asset.type!=='video') throw Error('Buffer video not ready; inspect dashboard.');
  return asset.id;
}
export function youtubeSchedulingType(env={}) {
 const mode=env.BUFFER_YOUTUBE_SCHEDULING_TYPE||'notification';
 if(!['automatic','notification'].includes(mode))throw Error('BUFFER_YOUTUBE_SCHEDULING_TYPE must be automatic or notification.');
 return mode;
}
export function bufferInput(service,id,post,assetId,mode='addToQueue',youtubeType='notification') {
 const metadata=service==='instagram'?{instagram:{type:'reel',shouldShareToFeed:true}}:service==='facebook'?{facebook:{type:'reel'}}:{youtube:{title:(post.title+' | MedPYQ #Shorts').slice(0,100),categoryId:'27',madeForKids:false,isAiGenerated:true}};
 return {channelId:id,text:post.text,schedulingType:service==='youtube'?youtubeSchedulingType({BUFFER_YOUTUBE_SCHEDULING_TYPE:youtubeType}):'automatic',mode,assets:[{video:{id:assetId}}],metadata};
}
export async function queueBuffer(destination,post,asset,env,fetcher=fetch) {
  const input=bufferInput(destination.service,destination.id,post,asset,env.GITHUB_EVENT_NAME==='workflow_dispatch'?'shareNow':'addToQueue',destination.service==='youtube'?youtubeSchedulingType(env):'notification');
  const data=await graph('mutation CreatePost($input: CreatePostInput!) { createPost(input: $input) { ... on PostActionSuccess { post { id } } ... on MutationError { message } } }',{input},env,fetcher);
  if (!data.createPost?.post?.id) throw Error('Buffer declined '+destination.service+' post; inspect dashboard.');
  return {service:destination.service,schedulingType:input.schedulingType,mode:input.mode};
}
export async function sendTelegram(id,post,env,fetcher=fetch) {
 const endpoint='https://api.telegram.org/bot'+env.TELEGRAM_BOT_TOKEN+'/';
 const data=await request(endpoint+'sendPoll',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({chat_id:id,type:'quiz',is_anonymous:true,allows_multiple_answers:false,...post.poll})},'Telegram quiz',fetcher);
 if(!data.ok||!data.result?.message_id)throw Error('Telegram declined quiz.');
 // Separate source/link message only after a successful native interactive quiz.
 const url=new URL('https://www.medpyq.com/quiz.html');url.search=new URLSearchParams({d:post.date,utm_source:'telegram',utm_medium:'organic_social',utm_campaign:'pyq_challenge'});
 const followup=await request(endpoint+'sendMessage',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({chat_id:id,text:post.source+'\nVote above first. Full explanation: '+url+'\nPractise with MedPYQ Pro.'})},'Telegram quiz link',fetcher);
 if(!followup.ok||!followup.result?.message_id)throw Error('Telegram quiz link declined.');
}
export function campaignDate(env,today){
 if(env.GITHUB_EVENT_NAME==='workflow_dispatch'&&env.MARKETING_PREVIEW_DATE){
  if(!validDate(env.MARKETING_PREVIEW_DATE))throw Error('Invalid preview date (YYYY-MM-DD)');
  return env.MARKETING_PREVIEW_DATE;
 }
 return today;
}
export async function verifyLiveQuiz(date,pool=campaign,fetcher=fetch){
 const expected=questionFor(pool,date);if(!expected)throw Error('No approved question');
 const options={redirect:'follow',signal:AbortSignal.timeout(15000),cache:'no-store'};
 const page=await fetcher('https://www.medpyq.com/quiz.html',options);
 if(!page.ok||!(await page.text()).includes('approved-quiz.mjs'))throw Error('Public quiz page not deployed; no posts sent.');
 const data=await fetcher('https://www.medpyq.com/approved-quizzes.json?d='+date,options);
 if(!data.ok)throw Error('Public quiz export not deployed; no posts sent.');
 const actual=questionFor(await data.json(),date);
 if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error('Live quiz differs from approved export; no posts sent.');
}
async function prepare(env) {
  await fs.mkdir(out,{recursive:true});
  const today=todayIST();
  const date=campaignDate(env,today);
  const start=env.MARKETING_START_DATE || date;
  const index=dayIndex(start,date);
  const active=Boolean(makePost(date,'telegram'));
  const live=index>=0 && env.MARKETING_ENABLED==='true' && liveEvent(env,index) && Boolean(env.MARKETING_START_DATE) && active;
  if(active) {
    const posts=Object.fromEntries(['instagram','facebook','youtube','telegram','whatsapp'].map(s=>[s,makePost(date,s)]));
    await fs.writeFile(path.join(out,'posts.json'),JSON.stringify({date,index,posts},null,2));
    await render(posts.telegram);
  }
  const state={date,today,index,active,live};
  await fs.writeFile(path.join(out,'state.json'),JSON.stringify(state));
  if(env.GITHUB_OUTPUT) await fs.appendFile(env.GITHUB_OUTPUT,`live=${live}\nactive=${active}\ndate=${date}\n`);
  console.log(active?'Campaign preview rendered.':'No approved PYQ scheduled; no posts.');
}
async function reserveCheck(env) {
  const state=JSON.parse(await fs.readFile(path.join(out,'state.json'),'utf8'));
  if(!state.live || state.today!==todayIST() || state.date!==campaignDate(env,todayIST()) || env.MARKETING_ENABLED!=='true' || !liveEvent(env,state.index)) throw Error('Live publication is not authorized.');
  if(!/^[\w.-]+\/[\w.-]+$/.test(env.GITHUB_REPOSITORY||'') || !env.GITHUB_TOKEN) throw Error('GitHub reservation check missing credentials.');
  await verifyLiveQuiz(state.date);
  const configured=destinations(env);
  if(configured.buffer.length) {
    const data=await graph('query { account { organizations { id } } }',{},env);
    if(!data.account?.organizations?.some(o=>o.id===env.BUFFER_ORGANIZATION_ID)) throw Error('Configured Buffer organization not accessible.');
    const query='query { channels(input: {organizationId: '+JSON.stringify(env.BUFFER_ORGANIZATION_ID)+'}) { id service isQueuePaused } }';
    const channelData=await graph(query,{},env);
    for(const dest of configured.buffer) {
      const channel=channelData.channels?.find(c=>c.id===dest.id && c.service===dest.service);
      if(!channel || channel.isQueuePaused) throw Error('Buffer channel missing, mismatched or paused: '+dest.service);
    }
  }
  const name='medpyq-marketing-reserved-'+state.date;
  const result=await request('https://api.github.com/repos/'+env.GITHUB_REPOSITORY+'/actions/artifacts?name='+name,{headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'}},'GitHub reservation');
  if(!Array.isArray(result.artifacts)) throw Error('Could not verify reservation.');
  const clear=!result.artifacts.some(a=>a.name===name);
  await fs.appendFile(env.GITHUB_OUTPUT,'clear='+clear+'\n');
  if(clear) await fs.writeFile(path.join(out,'reservation.json'),JSON.stringify({date:state.date,run:env.GITHUB_RUN_ID}));
  else console.log('Date already reserved; skipping to prevent duplicates.');
}
// Keep destinations independent and report partial outcomes without retries.
export async function deliverDestinations({buffer,telegram},date,env,{uploadVideo=upload,queue=queueBuffer,send=sendTelegram,postFor=makePost,logger=console}={}){
 const results=[];
 const fail=service=>{results.push({service,status:'failed'});logger.error(service+' delivery failed; check its dashboard before retrying.');};
 if(buffer.length){
   let asset;
   try{asset=await uploadVideo(env);if(!asset)throw Error('No uploaded asset');}catch{for(const d of buffer)fail(d.service);}
   if(asset)for(const d of buffer){
     try{const result=await queue(d,postFor(date,d.service),asset,env);
       const status=result.schedulingType==='notification'?'notification queued':result.mode==='shareNow'?'immediate publishing requested':'queued';
       results.push({service:d.service,status});logger.log(d.service+' '+status+'.');
     }catch{fail(d.service);}
   }
 }
 if(telegram){
   try{await send(telegram,postFor(date,'telegram'),env);results.push({service:'telegram',status:'sent'});logger.log('Telegram sent.');}
   catch{fail('telegram');}
 }
 return results;
}
async function publish(env) {
 const state=JSON.parse(await fs.readFile(path.join(out,'state.json'),'utf8'));
 const reservation=JSON.parse(await fs.readFile(path.join(out,'reservation.json'),'utf8'));
 if(!state.live || state.today!==todayIST() || state.date!==campaignDate(env,todayIST()) || reservation.date!==state.date || reservation.run!==env.GITHUB_RUN_ID || env.RESERVATION_CONFIRMED!=='true' || env.MARKETING_ENABLED!=='true' || !liveEvent(env,state.index)) throw Error('No authorized reservation.');
 const configured=destinations(env);
 const results=await deliverDestinations(configured,state.date,env);
 if(env.GITHUB_STEP_SUMMARY)await fs.appendFile(env.GITHUB_STEP_SUMMARY,'## Marketing delivery · '+state.date+'\\n\\n| Channel | Outcome |\\n| --- | --- |\\n'+results.map(r=>'| '+r.service+' | '+r.status+' |').join('\\n')+'\\n\\nNotification queued means manual publishing is still required. A failed destination is never retried automatically.\\n');
 if(results.some(r=>r.status==='failed'))throw Error('At least one destination failed; other results are recorded above. Check dashboards before any manual retry.');
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
 try {const command=process.argv[2]; if(command==='prepare') await prepare(process.env); else if(command==='check') await reserveCheck(process.env); else if(command==='publish') await publish(process.env); else throw Error('Unknown command.');}
 catch(e){console.error(e.message);process.exitCode=1;}
}



