import { createHmac } from 'node:crypto';
const DAY=86400000, START='2026-12-31';
const date=n=>new Date(n).toISOString().slice(0,10);
export function closedPeriod(today){
 const elapsed=Math.floor((Date.parse(today)-Date.parse(START))/DAY);
 // Leave two complete days for late network metrics.
 const count=Math.floor((elapsed-2)/28);
 if(!Number.isFinite(count)||count<1)return null;
 const from=Date.parse(START)+(count-1)*28*DAY;
 return {start:date(from),end:date(from+27*DAY)};
}
export const inPeriod=(d,p)=>d>=p.start&&d<=p.end;
export function signReport(body,key,timestamp){
 return createHmac('sha256',key).update(timestamp+'.'+body).digest('hex');
}
const types=['views','impressions','reach','reactions','likes','comments','shares','saves','clicks'];
export function metricValues(metrics){
 const out={};
 for(const m of metrics||[]){
  if(types.includes(m.type)&&typeof m.value==='number'&&Number.isFinite(m.value)&&m.value>=0)out[m.type]=Math.min(m.value,1e12);
 }
 return out;
}
const norm=s=>String(s??'').replace(/\s+/g,' ').trim();
export function matchPost(node,service,questions,makePost){
 return questions.find(q=>norm(node.text)===norm(makePost(q.date,service).text))||null;
}
export function summarizeChannel(nodes,service,questions,makePost,complete=true){
 const byDate=new Map(),duplicates=new Set();
 for(const n of nodes){
  const q=matchPost(n,service,questions,makePost);if(!q)continue;
  if(byDate.has(q.date)){duplicates.add(q.date);continue;}
  byDate.set(q.date,{date:q.date,metrics:metricValues(n.metrics)});
 }
 return {status:complete?'available':'partial',posts:[...byDate.values()].filter(p=>!duplicates.has(p.date)),duplicates:duplicates.size};
}
