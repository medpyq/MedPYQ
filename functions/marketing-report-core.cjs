'use strict';
const {createHmac,timingSafeEqual}=require('node:crypto');
const DAY=86400000,START=Date.parse('2026-12-31');
const day=n=>new Date(n).toISOString().slice(0,10);
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&day(Date.parse(d))===d;
const keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const int=(v,max=1e12)=>Number.isInteger(v)&&v>=0&&v<=max;
const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e12;
const sources=['instagram','facebook','youtube'];
const metricKeys=['views','impressions','reach','reactions','likes','comments','shares','saves','clicks'];
const exams=['neet-pg','inicet','fmge','upsc-cms'];
function latestPeriod(now=Date.now()){
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
 const count=Math.floor(((Date.parse(today)-START)/DAY-2)/28);
 if(count<1)return null;
 const from=START+(count-1)*28*DAY;return {start:day(from),end:day(from+27*DAY)};
}
function verifySignature(raw,ts,signature,key,now=Date.now()){
 if(!Buffer.isBuffer(raw)||raw.length>48000||!/^\d{13}$/.test(ts||'')||Math.abs(now-Number(ts))>300000||!/^[a-f0-9]{64}$/.test(signature||'')||!/^[a-f0-9]{64}$/.test(key||''))return false;
 const expected=createHmac('sha256',key).update(ts+'.').update(raw).digest();
 return timingSafeEqual(expected,Buffer.from(signature,'hex'));
}
function validate(body,now=Date.now()){
 const p=body?.period,latest=latestPeriod(now);
 if(!latest||!keys(p,['start','end'])||p.start!==latest.start||p.end!==latest.end)throw Error('Invalid reporting period');
 if(keys(body,['period','check'])&&body.check===true)return body;
 if(!keys(body,['period','schedule','channels','telegram','remaining'])||!int(body.remaining,400)||!Array.isArray(body.schedule)||body.schedule.length>11||!keys(body.channels,sources))throw Error('Invalid report');
 const dates=new Set();
 for(const q of body.schedule){
  if(!keys(q,['date','subject','exam'])||!validDate(q.date)||q.date<p.start||q.date>p.end||dates.has(q.date)||typeof q.subject!=='string'||!/[a-z]/i.test(q.subject)||!/^[-\w &/]{1,40}$/.test(q.subject)||!exams.includes(q.exam))throw Error('Invalid schedule');
  dates.add(q.date);
 }
 for(const c of Object.values(body.channels)){
  if(!keys(c,['status','posts','duplicates'])||!['available','partial','unavailable','not_configured'].includes(c.status)||!Array.isArray(c.posts)||c.posts.length>dates.size||!int(c.duplicates,11)||(c.status!=='available'&&c.status!=='partial'&&c.posts.length))throw Error('Invalid channel');
  const seen=new Set();
  for(const r of c.posts){
   if(!keys(r,['date','metrics'])||!dates.has(r.date)||seen.has(r.date)||!r.metrics||typeof r.metrics!=='object'||Array.isArray(r.metrics)||!Object.entries(r.metrics).every(([k,v])=>metricKeys.includes(k)&&num(v)))throw Error('Invalid metrics');
   seen.add(r.date);
  }
 }
 const t=body.telegram;
 if(!keys(t,['status','members'])||!['available','unavailable','not_configured'].includes(t.status)||(t.status==='available'?!int(t.members):t.members!==null))throw Error('Invalid Telegram data');
 return body;
}
// Compare within a platform and metric only; normalize per-post to avoid volume bias.
function recommendations(report){
 const topics=new Map(),channels=[];
 for(const [service,c] of Object.entries(report.channels)){
  if(c.status!=='available'||c.posts.length<2)continue;
  const metric=['views','impressions','reach','reactions','likes'].find(m=>c.posts.filter(p=>Object.hasOwn(p.metrics,m)).length>=2);
  if(!metric)continue;
  const observed=c.posts.filter(p=>Object.hasOwn(p.metrics,metric));
  const mean=observed.reduce((s,p)=>s+p.metrics[metric],0)/observed.length;
  if(!mean)continue;
  channels.push({service,metric,measured:observed.length});
  for(const p of observed){
   const subject=report.schedule.find(q=>q.date===p.date)?.subject;if(!subject)continue;
   const t=topics.get(subject)||{ratio:0,count:0,dates:new Set()};t.ratio+=p.metrics[metric]/mean;t.count++;t.dates.add(p.date);topics.set(subject,t);
  }
 }
 const prioritized=[...topics].filter(([,t])=>t.dates.size>=2).map(([subject,t])=>({subject,samples:t.dates.size,relative:Math.round(t.ratio/t.count*100)/100})).sort((a,b)=>b.relative-a.relative).slice(0,3);
 return {channels,prioritized,guidance:prioritized.length?'Prioritize stronger measured subjects in the next reviewed batch; maintain coverage of all four exams.':'Not enough comparable data yet. Continue the balanced approved schedule and reassess next cycle.'};
}
module.exports={latestPeriod,verifySignature,validate,recommendations};
