import {canonicalQuestionId, questionRefId} from './fmge-ids.mjs';
export const EXAMS = ['neet-pg','inicet','fmge','upsc-cms'];
export const SUBJECTS = ['anatomy','physiology','biochemistry','pharmacology','microbiology','pathology','fmt','cfm','ent','ophthalmology','medicine','surgery','obg','paediatrics','orthopaedics','psychiatry','dermatology','anaesthesia','radiology'];
export const normalizeSubject = s => ({pediatrics:'paediatrics',anesthesiology:'anaesthesia',anesthesia:'anaesthesia',orthopedics:'orthopaedics'})[String(s).toLowerCase()] || String(s).toLowerCase();
export const isRecord = q => q && typeof q==='object' && !Array.isArray(q) && typeof q.q==='string' && typeof q.stem==='string' && Array.isArray(q.options);
const examLabel = {'neet-pg':'NEET PG',inicet:'INICET',fmge:'FMGE','upsc-cms':'UPSC CMS'};
const prefixes = {'neet-pg':/^N\d+$/i,inicet:/^IN\d+$/i,fmge:/^(?:F\d+|FMGE[A-Z0-9_-]+)$/i,'upsc-cms':/^CMS\d+$/i};
export const allowedSubjects = e => e==='upsc-cms'?['medicine','paediatrics','surgery','obg','cfm']:SUBJECTS;
const own = (v,k) => Object.prototype.hasOwnProperty.call(v,k);
const copy = v => JSON.parse(JSON.stringify(v));
export function stable(v) {
  if(v===null || typeof v!=='object')return JSON.stringify(v);
  if(Array.isArray(v))return '['+v.map(stable).join(',')+']';
  return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
}
export function contentIdentity(q) {
  return stable([q.stem,q.options,q.ans_key,q.img||'',q.explanation||'',q.year_paper||'']);
}
function conceptHints(raw) {
  const list=Array.isArray(raw)?raw:[];
  const aspects=new Set('anatomy physiology mechanism pathogenesis clinical_features diagnosis investigation classification prognosis treatment adverse_effect prevention epidemiology pathology microbiology pharmacology procedure complication interpretation genetics definition other'.split(' '));
  return list.slice(0,6).filter(x=>x&&typeof x.entity==='string'&&typeof x.focus==='string'&&aspects.has(x.aspect)&&['high','uncertain'].includes(x.confidence)).map(x=>({entity:x.entity.replace(/<[^>]*>/g,'').trim().slice(0,120),aspect:x.aspect,focus:x.focus.replace(/<[^>]*>/g,'').trim().slice(0,160),confidence:x.confidence})).filter(x=>x.entity&&x.focus);
}
export function validateImport(payload,exam,target,sanitize,chapters={}) {
  if(!EXAMS.includes(exam))throw Error('Unknown exam.');
  let groups;
  if(Array.isArray(payload))groups={[normalizeSubject(target)]:payload};
  else if(payload && typeof payload==='object' && payload.subjects && typeof payload.subjects==='object' && !Array.isArray(payload.subjects))groups=payload.subjects;
  else throw Error('Expected a native question array or {subjects: {anatomy: [...]}}.');
  const output={},seen=new Map(),warnings=[];let count=0;
  for(const [raw,rows] of Object.entries(groups)){
    const subject=normalizeSubject(raw);
    if(!allowedSubjects(exam).includes(subject))throw Error('Unknown or unsupported subject: '+raw);
    if(!Array.isArray(rows))throw Error('Expected array for '+raw);
    if(own(output,subject))throw Error('Repeated subject alias: '+raw);
    output[subject]=[];
    const ids=new Set();
    for(const source of rows){
      if(++count>600)throw Error('Limit is 600 subject records per batch.');
      if(!isRecord(source))throw Error(raw+': invalid question record at '+count);
      const id=canonicalQuestionId(source.q.trim().toUpperCase(),exam,source.year_paper?.trim());
      if(!prefixes[exam].test(id))throw Error(id+': incorrect exam ID prefix or invalid ID.');
      if(ids.has(id))throw Error(id+': duplicated within '+subject);
      ids.add(id);
      const actualExam=String(source.exam||'').toUpperCase().replace(/[^A-Z]/g,'');
      const validExam=exam==='upsc-cms'?['UPSC','UPSCCMS']: [examLabel[exam].replace(/[^A-Z]/g,'')];
      if(actualExam && !validExam.includes(actualExam))throw Error(id+': exam does not match selected exam.');
      if(source.options.length<2||source.options.length>6||!source.options.every(x=>typeof x==='string'&&x.trim()))throw Error(id+': invalid options.');
      const answer=String(source.ans_key||'').trim().toUpperCase();
      if(!/^[A-F]$/.test(answer)||answer.charCodeAt(0)-65>=source.options.length)throw Error(id+': invalid answer.');
      if(typeof source.explanation!=='string'||!source.explanation.trim()||!source.stem.trim())throw Error(id+': stem and explanation are required.');
      if(typeof source.year_paper!=='string'||!source.year_paper.trim())throw Error(id+': year_paper is required.');
      let tags=Array.isArray(source.subject)?source.subject:[source.subject];
      if(!tags.length||!tags.every(t=>typeof t==='string'&&t.trim()))throw Error(id+': original chapter tag(s) required.');
      tags=[...new Set(tags.map(t=>t.trim()))];
      if(chapters[subject]?.length)for(const tag of tags)if(!chapters[subject].includes(tag))throw Error(id+': chapter not in '+subject+' curriculum: '+tag);
      let image=source.img||'';
      if(typeof image!=='string')throw Error(id+': invalid img.');
      if(image){try{let url=new URL(image);if(url.protocol!=='https:'||url.username||url.password)throw Error();}catch{throw Error(id+': img must be HTTPS.');}}
      const q={q:id,stem:sanitize(source.stem),img:image,ans_key:answer,options:source.options.map(sanitize),subject:Array.isArray(source.subject)?tags:tags[0],exam:examLabel[exam],year_paper:source.year_paper.trim(),explanation:sanitize(source.explanation)};
      const hints=conceptHints(source.concepts);if(hints.length)q.concepts=hints;
      if(!q.stem.trim()||!q.explanation.trim()||q.options.some(x=>!x.trim()))throw Error(id+': empty after HTML sanitation.');
      if(q.stem!==source.stem||q.explanation!==source.explanation||q.options.some((x,i)=>x!==source.options[i]))warnings.push(id+': HTML normalized/sanitized — inspect preview.');
      if(seen.has(id)&&seen.get(id)!==contentIdentity(q))throw Error(id+': inconsistent content across incoming subjects.');
      seen.set(id,contentIdentity(q));output[subject].push(q);
    }
  }
  if(!count)throw Error('No questions to import.');
  return {groups:output,count,warnings,unique:seen.size};
}
// One logical question may have independent chapter assignments in several subjects.
export function uniqueQuestions(groups) {
  const entries=new Map();
  for(const [s,rows] of Object.entries(groups))for(const q of rows){
    if(!entries.has(q.q))entries.set(q.q,{q,assignments:{}});
    entries.get(q.q).assignments[s]=Array.isArray(q.subject)?[...q.subject]:[q.subject];
  }
  return [...entries.values()];
}
export function replaceDraftQuestion(groups,id,edit,assignments) {
  const original=uniqueQuestions(groups).find(entry=>entry.q.q===id);
  if(!original)throw Error('Question not in draft.');
  const selected=Object.entries(assignments).filter(([,tags])=>Array.isArray(tags)&&tags.length);
  if(!selected.length)throw Error('Choose at least one subject and chapter.');
  const result=copy(groups), pending=new Map(selected);
  const record=tags=>{const distinct=[...new Set(tags)];return {...original.q,...edit,subject:distinct.length===1?distinct[0]:distinct};};
  for(const subject of Object.keys(result)){
    const rows=result[subject], i=rows.findIndex(q=>q.q===id);
    if(i<0)continue;
    if(pending.has(subject)){rows[i]=record(pending.get(subject));pending.delete(subject);}
    else rows.splice(i,1);
    if(!rows.length)delete result[subject];
  }
  for(const [subject,tags] of pending)(result[subject] ||= []).push(record(tags));
  return result;
}
// Append new subject copies and add chapter tags only to matching existing content.
// Never delete or replace existing question content; conflicting content blocks the batch.
export function makePlan(current,groups) {
  const original=current||{}, next=copy(original), index=new Map(), local=new Map();
  if(Array.isArray(original)||typeof original!=='object')throw Error('Unexpected exam root; import stopped.');
  for(const [subject,bank] of Object.entries(original)){
    if(!bank||typeof bank!=='object')continue;
    for(const [key,q] of Object.entries(bank)){
      if(!isRecord(q))continue;
      const id=canonicalQuestionId(q.q.trim().toUpperCase(),'fmge',q.year_paper), canonical=normalizeSubject(subject);
      if(!index.has(id))index.set(id,[]);
      index.get(id).push(q);
      const lk=canonical+'|'+id;
      if(!local.has(lk))local.set(lk,[]);
      local.get(lk).push({q,subject,key});
    }
  }
  const changes=[],skips=[],tagUpdates=[];
  for(const [subject,rows] of Object.entries(groups)){
    const aliases=Object.keys(next).filter(k=>normalizeSubject(k)===subject);
    const populated=aliases.filter(k=>Object.values(next[k]||{}).some(isRecord));
    if(populated.length>1)throw Error('Two populated aliases for '+subject+'; resolve before import.');
    // Canonical keys are what viewer uses; do not silently write to a noncanonical populated bank.
    if(populated.length&&populated[0]!==subject)throw Error('Existing noncanonical populated subject '+populated[0]+'; migration required.');
    for(const q of rows){
      const id=q.q, prev=local.get(subject+'|'+id)||[];
      if(prev.length>1)throw Error(id+': duplicate existing records in '+subject);
      const copies=index.get(id)||[];
      if(copies.some(old=>contentIdentity(old)!==contentIdentity(q)))throw Error(id+': content conflicts with existing record. No overwrite performed.');
      if(prev.length){
        // Only additive metadata changes are permitted; preserve existing tags, keys and content.
        const {q:old,subject:storedSubject,key}=prev[0];
        const oldTags=Array.isArray(old.subject)?old.subject:(typeof old.subject==='string'?[old.subject]:[]);
        if(!oldTags.length||!oldTags.every(t=>typeof t==='string'))throw Error(id+': existing chapter tags need manual review.');
        const incoming=Array.isArray(q.subject)?q.subject:[q.subject];
        const added=incoming.filter(t=>!oldTags.includes(t));
        if(!added.length){skips.push({subject,id});continue;}
        const merged=[...new Set([...oldTags,...added])];
        next[storedSubject][key].subject=merged;
        tagUpdates.push({subject,id,added});continue;
      }
      let bank=next[subject];
      if(bank==null||(typeof bank==='object'&&!Array.isArray(bank)&&Object.keys(bank).length===1&&bank.init===0))bank=[];
      if(typeof bank!=='object'||bank===null)throw Error('Invalid subject container '+subject);
      const priorRef=copies.map(questionRefId).find(ref=>ref&&ref!==q.q);
      const newRecord=priorRef?{...q,legacy_qid:priorRef}:q;
      if(Array.isArray(bank)){bank.push(newRecord);}
      else {
        let n=Math.max(-1,...Object.keys(bank).filter(k=>/^\d+$/.test(k)).map(Number))+1;
        if(!Number.isSafeInteger(n))throw Error('Invalid subject index.');
        bank[String(n)]=newRecord;
      }
      next[subject]=bank;changes.push({subject,id});
    }
  }
  return {next,changes,skips,tagUpdates};
}

// Firebase get() alone does not guarantee that the transaction's local cache
// has been initialized. Hold a value listener throughout the transaction.
export async function commitReviewedImport({original,groups,approved,subscribe,transact,timeoutMs=20000,planNext=current=>makePlan(current,groups).next}) {
  let stop, timer;
  let abortReason='';
  try {
    const first = await new Promise((resolve,reject)=>{
      timer=setTimeout(()=>reject(Error('Timed out waiting for Firebase data. No import was attempted; check your connection and validate again.')),timeoutMs);
      stop=subscribe(value=>{clearTimeout(timer);resolve(value);},error=>{clearTimeout(timer);reject(error);});
    });
    if(!approved())throw Error('Review or administrator session changed. Validate again.');
    if(stable(first)!==stable(original))throw Error('Database changed since preview. Validate again before importing.');
    const tx=await transact(current=>{
      if(!approved()){abortReason='Review or administrator session changed.';return undefined;}
      if(stable(current)!==stable(original)){
        abortReason='Firebase transaction snapshot differs from the reviewed database.';
        return undefined;
      }
      abortReason='';
      return planNext(current);
    });
    if(!tx.committed)throw Error((abortReason||'Firebase did not commit the transaction.')+' No batch was committed. Validate again before retrying.');
    return tx;
  } finally {clearTimeout(timer);if(typeof stop==='function')stop();}
}
