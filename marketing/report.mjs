import {readFile} from 'node:fs/promises';
import {graph,todayIST,makePost} from './run.mjs';
import {closedPeriod,inPeriod,summarizeChannel,signReport} from './report-core.mjs';
const env=process.env, period=closedPeriod(todayIST());
if(!period){console.log('No closed 28-day period yet.');process.exit(0);}
if(env.GITHUB_EVENT_NAME!=='schedule'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_RUN_ATTEMPT!=='1'||env.MARKETING_ENABLED!=='true'){console.log('Report disabled or non-scheduled run.');process.exit(0);}
const key=env.MARKETING_REPORT_SIGNING_KEY;
if(!/^[a-f0-9]{64}$/.test(key||''))throw Error('Report signing key not configured.');
const endpoint='https://us-central1-medpyq-elearning.cloudfunctions.net/ingestMarketingReport';
const checked=JSON.stringify({period,check:true});
async function transmit(body){
 const timestamp=String(Date.now());
 const r=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json','x-report-timestamp':timestamp,'x-report-signature':signReport(body,key,timestamp)},body,signal:AbortSignal.timeout(90000),redirect:'error'});
 if(!r.ok)throw Error('Marketing report endpoint HTTP '+r.status);
 return r.json();
}
const status=await transmit(checked);
if(status.exists){console.log('Latest closed period already reported.');process.exit(0);}
const pool=JSON.parse(await readFile(new URL('../approved-quizzes.json',import.meta.url),'utf8'));
const questions=pool.questions.filter(q=>inPeriod(q.date,period));
const channels={};
for(const service of ['instagram','facebook','youtube']){
 const id=env['BUFFER_'+service.toUpperCase()+'_CHANNEL_ID'];
 if(!id){channels[service]={status:'not_configured',posts:[],duplicates:0};continue;}
 try{
  let cursor=null,all=[],complete=false,metricsAvailable=true;
  for(let i=0;i<8;i++){
   const query='query { posts(first: 50 '+(cursor?', after: '+JSON.stringify(cursor):'')+', input: { organizationId: '+JSON.stringify(env.BUFFER_ORGANIZATION_ID)+', filter: {status: [sent], channelIds: ['+JSON.stringify(id)+']} }) { edges { node { id text dueAt channelId metrics { type value } } } pageInfo { endCursor hasNextPage } } }';
   let res;try{res=await graph(metricsAvailable?query:query.replace('metrics { type value }',''),{},env);}catch(e){if(!metricsAvailable||i!==0)throw e;metricsAvailable=false;res=await graph(query.replace('metrics { type value }',''),{},env);}const p=res.posts;if(!Array.isArray(p?.edges)||!p.pageInfo)throw Error('Invalid Buffer response');
   all.push(...p.edges.map(e=>e.node).filter(n=>n.channelId===id));
   if(!p.pageInfo.hasNextPage){complete=true;break;}
   if(!p.pageInfo.endCursor||cursor===p.pageInfo.endCursor)break;
   cursor=p.pageInfo.endCursor;
  }
  channels[service]=summarizeChannel(all,service,questions,makePost,complete&&metricsAvailable);
 }catch{channels[service]={status:'unavailable',posts:[],duplicates:0};}
}
let telegram={status:'not_configured',members:null};
if(env.TELEGRAM_BOT_TOKEN&&env.TELEGRAM_CHANNEL_ID){
 telegram={status:'unavailable',members:null};
 try{
  const r=await fetch('https://api.telegram.org/bot'+env.TELEGRAM_BOT_TOKEN+'/getChatMemberCount',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({chat_id:env.TELEGRAM_CHANNEL_ID}),signal:AbortSignal.timeout(15000),redirect:'error'});
  const j=await r.json();if(r.ok&&j.ok&&Number.isInteger(j.result)&&j.result>=0)telegram={status:'available',members:j.result};
 }catch{}
}
const schedule=questions.map(q=>({date:q.date,subject:q.subject,exam:q.appearances[0].exam}));
const remaining=pool.questions.filter(q=>q.date>=todayIST()).length;
await transmit(JSON.stringify({period,schedule,channels,telegram,remaining}));
console.log('28-day report submitted to private MedPYQ admin centre.');
