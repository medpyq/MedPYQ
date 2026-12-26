'use strict';
const {createHash}=require('node:crypto');
const hash=s=>createHash('sha256').update(String(s)).digest('hex').slice(0,24);
const norm=x=>String(x??'').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/gi,' and ').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
const subjects=new Set('anatomy physiology biochemistry pharmacology microbiology pathology fmt cfm ent ophthalmology medicine surgery obg paediatrics orthopaedics psychiatry dermatology anaesthesia radiology'.split(' '));
const aliases={anat:'anatomy',physio:'physiology',biochem:'biochemistry',pharma:'pharmacology',micro:'microbiology',patho:'pathology',forensic:'fmt',psm:'cfm',communitymedicine:'cfm',ophthal:'ophthalmology',med:'medicine',surg:'surgery',pediatrics:'paediatrics',peds:'paediatrics',ortho:'orthopaedics',orthopedics:'orthopaedics',psych:'psychiatry',derma:'dermatology',anesthesia:'anaesthesia',anesthesiology:'anaesthesia',radio:'radiology'};
function subjectKey(x){const base=String(x).toLowerCase().split(/[_-]/)[0];const s=aliases[base]||base;return subjects.has(s)?s:null;}
const aspects=new Set('anatomy physiology mechanism pathogenesis clinical_features diagnosis investigation classification prognosis treatment adverse_effect prevention epidemiology pathology microbiology pharmacology procedure complication interpretation genetics definition other'.split(' '));
const vals=x=>Array.isArray(x)?x:Object.values(x||{});
const stop=new Set('the a an in on of to for with is are was were be been has have had this that these those which what following most likely patient presents presented given below above image picture shown case year old male female woman man child options except not true false about describe explain discuss name list short note write question answer correct'.split(' '));
function words(x){return new Set(norm(x).split(' ').filter(w=>w.length>2&&!stop.has(w)&&!/^\d+$/.test(w)));}
function tags(q){return vals(q.concepts).slice(0,6).map(v=>({entity:norm(v?.entity).slice(0,120),aspect:String(v?.aspect||'').toLowerCase(),focus:norm(v?.focus).slice(0,160),confidence:v?.confidence})).filter(v=>v.entity.length>=3&&v.focus.length>=4&&aspects.has(v.aspect)&&v.confidence==='high'&&v.aspect!=='other'&&!/^(general|overview|clinical|management|diagnosis|treatment|definition)$/.test(v.focus));}
function profRef(col,bank,id){return 'PROF_'+Buffer.from(JSON.stringify(['prof:'+col,bank,id])).toString('hex');}
function pgRef(q){return q.year_paper==='2026 January'&&/^FMGE2026-JAN-Q\d+$/i.test(q.legacy_qid||'')&&'F'+Number(q.legacy_qid.split('-Q').at(-1))===q.q?q.legacy_qid:q.q;}
const safeId=s=>typeof s==='string'&&s.length>0&&s.length<220&&!/[.#$\/\[\]\x00-\x1F\x7F]/.test(s);
function collect(pg,prof,pgEdits={},profEdits={}){
 const by=new Map(),conflicts=new Set();
 const add=r=>{
  const prev=by.get(r.key);
  if(prev){
   if(prev.fingerprint!==r.fingerprint){conflicts.add(r.key);return;}
   prev.subjects.add(r.subject);return;
  }
  r.subjects=new Set([r.subject]);by.set(r.key,r);
 };
 function record(q,meta,edit){if(!q||!safeId(q.q)||typeof q.stem!=='string'||!norm(q.stem))return;
  const original=q; q={...q,...(edit||{})};const opts=vals(q.options).map(String),answer=opts[String(q.ans_key||'').toUpperCase().charCodeAt(0)-65]||'';
  const stem=norm(q.stem),hasImage=Boolean(q.img||q.image||/<img\b/i.test(q.stem)||opts.some(o=>/<img\b/i.test(o)));
  const fingerprint=hash(JSON.stringify([stem,opts.map(norm).sort(),norm(answer),q.year_paper||q.examBatch||'',q.img||q.image||'']));
  const duplicate=!hasImage&&stem.length>=35&&words(stem).size>=4&&(!opts.length||answer)?hash(JSON.stringify([stem,opts.map(norm).sort(),norm(answer)])):null;
  const hints=edit&&(edit.stem!==undefined||edit.ans_key!==undefined||edit.options!==undefined)?[]:tags(original);
  add({...meta,id:original.q,stem:stem.slice(0,300),fingerprint,duplicate,hints,terms:words(stem+' '+answer),answer:norm(answer),q:{stem:q.stem,options:opts,ans_key:String(q.ans_key||''),...(typeof(q.img||q.image)==='string'?{image:q.img||q.image}:{}),...(meta.kind==='pg'&&typeof q.explanation==='string'?{explanation:q.explanation}:{})}});
 }
 for(const [exam,banks] of Object.entries(pg||{}))if(['neet-pg','inicet','upsc-cms','fmge'].includes(exam))for(const [bank,rows] of Object.entries(banks||{})){
  const subject=subjectKey(bank);if(!subject)continue;
  for(const q of vals(rows))if(q?.q){const ref=pgRef(q);if(!safeId(ref))continue;const key='pg_'+hash(exam+'|'+ref);record(q,{key,ref,exam,subject,kind:'pg'},pgEdits?.[subject]?.overrides?.[String(q.q).toUpperCase()]||pgEdits?.[subject]?.overrides?.[String(ref).toUpperCase()]);}
 }
 for(const [college,banks] of Object.entries(prof||{}))if(safeId(college))for(const [bank,v] of Object.entries(banks||{})){
  const subject=subjectKey(bank);if(!subject||!safeId(bank))continue;
  for(const q of vals(v?.qnaData))if(q?.q){const ref=profRef(college,bank,q.q);const key='prof_'+hash(JSON.stringify([college,bank,q.q]));record(q,{key,ref,college,bank,subject,kind:'prof'},profEdits?.[college]?.[bank]?.overrides?.[String(q.q).toUpperCase()]);}
 }
 for(const key of conflicts)by.delete(key);
 return {records:[...by.values()],conflicts:[...conflicts]};
}
function build(pg,prof,pgEdits={},profEdits={},review={}){
 const {records,conflicts}=collect(pg,prof,pgEdits,profEdits);
 const groups=new Map(),index=new Map(),reviewRows={};
 const add=(key,title,r)=>{if(!groups.has(key))groups.set(key,{slug:key,title,members:new Map()});groups.get(key).members.set(r.key,r);};
 for(const r of records){
  if(review[r.key]?.excluded===true)continue;
  if(r.duplicate)add('auto_exact_'+r.duplicate,'Repeated question',r);
  const checked=review[r.key]?.concepts;const hints=checked?tags({concepts:checked}):r.hints;
  for(const t of hints){const title=t.entity+' — '+t.focus;add('auto_concept_'+hash([t.entity,t.aspect,t.focus].join('|')),title,r);}
  for(const w of r.terms){if(!index.has(w))index.set(w,[]);index.get(w).push(r);}
 }
 const included=new Map(),projections={},pgCards={},profCards={};
 for(const g of groups.values()){
  if(g.members.size<2)continue;
  for(const subject of new Set([...g.members.values()].flatMap(r=>[...r.subjects]))){
   const members=[...g.members.values()].filter(r=>r.subjects.has(subject));
   // The existing viewer can resolve only its loaded subject; do not advertise inaccessible cross-subject members.
   if(members.length<2)continue;
   for(const r of members){if(!included.has(r.key))included.set(r.key,[]);if(!included.get(r.key).includes(g.slug))included.get(r.key).push(g.slug);}
   const p=projections[subject]||={clusters:{}};
   p.clusters[g.slug]={slug:g.slug,title:g.title,members:members.map(r=>({key:r.key,ref:r.ref,id:r.id,kind:r.kind,...(r.kind==='pg'?{exam:r.exam}:{college:r.college,bank:r.bank})}))};
   if(members.some(r=>r.kind==='prof'))for(const r of members){if(r.kind==='pg')pgCards[r.key]={...r.q,label:r.exam.toUpperCase()+' · '+r.id};else profCards[r.key]={stem:r.q.stem,options:r.q.options,...(r.q.image?{image:r.q.image}:{}),label:'AIIMS '+r.college+' · '+r.id};}
  }
 }
 for(const r of records){
  const links=included.get(r.key)||[];
  // Bounded lexical shortlist for review, not an automatic medical equivalence claim.
  const candidates=new Map();
  if(!links.length&&review[r.key]?.excluded!==true)for(const w of r.terms){const list=index.get(w)||[];if(list.length>150)continue;for(const other of list){if(other.key===r.key||![...r.subjects].some(s=>other.subjects.has(s)))continue;candidates.set(other.key,(candidates.get(other.key)||0)+1);}}
  const suggestions=[...candidates].filter(([,n])=>n>=3).map(([key,n])=>({key,score:n})).sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key)).slice(0,4);
  reviewRows[r.key]={id:r.id,source:r.kind==='pg'?r.exam:r.college+'/'+r.bank,subjects:[...r.subjects],stem:r.q.stem,answer:r.answer,status:review[r.key]?.excluded?'excluded':links.length?'linked':r.hints.length?'concept-without-variation':'review',...(links.length?{groups:links}:{}),...(suggestions.length?{suggestions}:{})};
 }
 return {projections,pgCards,profCards,reviewRows,stats:{records:records.length,linked:included.size,unlinked:records.length-included.size,conflicts,concepts:[...groups.values()].filter(g=>g.members.size>=2).length}};
}
module.exports={build,collect,tags,profRef,subjectKey};
