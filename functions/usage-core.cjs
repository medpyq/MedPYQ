'use strict';
const PAGE_KEYS=new Set(['home','qbank','tests','performance','account','other']);
const EXAMS=['neet-pg','inicet','fmge','upsc-cms'];
function istDayKey(ms=Date.now()){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(ms));
 const get=k=>parts.find(p=>p.type===k)?.value||'';
 return get('year')+'-'+get('month')+'-'+get('day');
}
function validDay(s){return typeof s==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;}
function validPage(s){return PAGE_KEYS.has(s)?s:'other';}
function safeCount(v){return Number.isSafeInteger(v)&&v>0?Math.min(v,10000000):0;}
function mergeActivity(old={},page='other',now=Date.now()){
 const prior=old&&typeof old==='object'?old:{};
 const last=Number.isFinite(prior.lastSeen)?prior.lastSeen:0;
 const hour=String(new Date(now).toLocaleString('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',hourCycle:'h23'})).padStart(2,'0');
 const hourly={...(prior.hourly||{})};
 if(now-last>=60000)hourly[hour]=(safeCount(hourly[hour])+1);
 return {
  firstSeen:Number.isFinite(prior.firstSeen)?prior.firstSeen:now,
  lastSeen:now,
  page:validPage(page),
  sessions:safeCount(prior.sessions)+(prior.firstSeen?0:1),
  activeMs:Math.min(86400000,(Number.isFinite(prior.activeMs)?Math.max(0,prior.activeMs):0)+(last&&now>=last&&now-last<=600000?Math.min(300000,now-last):0)),
  hourly
 };
}
function validRange(from,to){
 if(!validDay(from)||!validDay(to))return false;
 const days=(Date.parse(to+'T00:00:00Z')-Date.parse(from+'T00:00:00Z'))/86400000;
 return days>=0&&days<=29;
}
// Aggregate only existing signed-in heartbeat records; no new tracking.
function summarizeDays(days,recordsByDay){
 const visits=new Map();
 const daily=days.map((date,i)=>{
  let activeUsers=0;const hourly=Array(24).fill(0);
  for(const [uid,record] of Object.entries(recordsByDay[i]||{})){
   if(!record||!Number.isFinite(record.lastSeen))continue;
   activeUsers++;visits.set(uid,(visits.get(uid)||0)+1);
   for(let h=0;h<24;h++)hourly[h]+=safeCount(record.hourly?.[String(h).padStart(2,'0')]);
  }
  return {date,activeUsers,hourly};
 });
 return {daily,returningUsers:[...visits.values()].filter(n=>n>=2).length};
}
module.exports={PAGE_KEYS,EXAMS,istDayKey,validDay,validPage,mergeActivity,validRange,safeCount,summarizeDays};
