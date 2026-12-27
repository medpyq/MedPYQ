import {matchesQuestionId,questionRefId,displayQuestionId} from './fmge-ids.mjs';
import {mapLimit,validExam} from './app-core.mjs';
export const SUBJECT_KEYS = Object.freeze(['anatomy','physiology','biochemistry','pharmacology','microbiology','pathology','fmt','cfm','ent','ophthalmology','medicine','surgery','obg','paediatrics','orthopaedics','psychiatry','dermatology','anaesthesia','radiology']);
export function examFromId(id) {
    const v=String(id||'').trim().toUpperCase();
    if (/^N\d+$/.test(v)) return 'neet-pg';
    if (/^(IN|INI)\d+$/.test(v)) return 'inicet';
    if (/^(CMS|UPSC)\d+$/.test(v)) return 'upsc-cms';
    if (/^F\d+$|^FMGE2026-JAN-Q\d+$/.test(v)) return 'fmge';
    return null;
}
const safeKey = value => typeof value==='string' && value.length>0 && !/[.#$\[\]/\x00-\x1f\x7f]/.test(value);
const normalizeOption = value => String(value ?? '').trim().replace(/\s+/g,' ');
export const validAnswer = (key,q) => typeof key==='string' && /^[A-F]$/.test(key) && Array.isArray(q?.options) && key.charCodeAt(0)-65<q.options.length;
export function correctionFor(q,exam,entries) {
    const ids=[q.q,q.uid,q.legacy_qid,questionRefId(q),displayQuestionId(q)].filter(Boolean).map(id=>String(id).toUpperCase());
    const matches=entries.filter(({id,edit})=>edit && ids.includes(String(id).toUpperCase()) && (edit.examKey ? edit.examKey===exam : examFromId(id)===exam));
    matches.sort((a,b)=>(Number(b.edit.updatedAt)||0)-(Number(a.edit.updatedAt)||0));
    const best=matches[0];
    if(!best) return null;
    // A same-time conflicting correction is ambiguous, never choose silently.
    const tied=matches.filter(x=>(Number(x.edit.updatedAt)||0)===(Number(best.edit.updatedAt)||0));
    const signature=x=>JSON.stringify([x.edit.optionText ?? x.edit.ans_key,x.edit.explanation]);
    if(tied.some(x=>signature(x)!==signature(best))) throw new Error('Conflicting answer corrections for '+q.q);
    return best.edit;
}
export function applyCorrection(q,edit) {
    if(!edit) return q;
    let ans=edit.ans_key;
    if(typeof edit.optionText==='string') {
        const indexes=q.options.map((o,i)=>normalizeOption(o)===normalizeOption(edit.optionText)?i:-1).filter(i=>i!==-1);
        if(indexes.length!==1) throw new Error('Corrected option does not match uniquely for '+q.q);
        ans=String.fromCharCode(65+indexes[0]);
    }
    if(!validAnswer(ans,q)) throw new Error('Invalid corrected answer for '+q.q);
    return {...q,ans_key:ans,explanation:typeof edit.explanation==='string'?edit.explanation:q.explanation};
}
export async function readCorrections(read,subjects=SUBJECT_KEYS) {
    const result=await mapLimit([...new Set(subjects)],6,async subject=>{
        try { const val=await read(subject); return {entries:Object.entries(val||{}).map(([id,edit])=>({id,edit,subject}))}; }
        catch { return {failed:subject,entries:[]}; }
    });
    return {entries:result.flatMap(r=>r.entries),failed:result.filter(r=>r.failed).map(r=>r.failed)};
}
export function refreshCorrections(questions,exam,entries) {
    let issues=0,changed=0;
    const updated=questions.map(q=>{
        try {const edit=correctionFor(q,exam,entries);const next=applyCorrection(q,edit);if(next.ans_key!==q.ans_key||next.explanation!==q.explanation)changed++;return next;}
        catch {issues++;return q;}
    });
    return {questions:updated,issues,changed};
}
// Build one atomic, backwards-compatible multi-location update. No database
// schema migration or new top-level permissions required.
export function planAnswerUpdate(bank,source,exam,newKey,explanation,activeSubject,now=Date.now()) {
    const qid=questionRefId(source);
    if(!validExam(exam)||!safeKey(qid)||!safeKey(activeSubject)||!validAnswer(newKey,source)||typeof explanation!=='string') throw new Error('Invalid answer edit');
    const optionText=normalizeOption(source.options[newKey.charCodeAt(0)-65]);
    if(!optionText) throw new Error('Correct option must contain text');
    const targets=[];
    for(const [subject,records] of Object.entries(bank||{})) {
        if(!safeKey(subject)) continue;
        for(const [key,q] of Object.entries(records||{})) {
            if(!safeKey(key)||!q||!matchesQuestionId(q,qid)) continue;
            const edited=applyCorrection(q,{ans_key:newKey,optionText,explanation});
            targets.push({subject,key,q,ans:edited.ans_key});
        }
    }
    if(!targets.length || !targets.some(t=>t.subject===activeSubject)) throw new Error('Question not found in the active bank');
    const patch={},bySubject=new Map();
    for(const t of targets) {
        if(bySubject.has(t.subject)&&bySubject.get(t.subject)!==t.ans) throw new Error('Conflicting copies in '+t.subject);
        bySubject.set(t.subject,t.ans);
        const base='question_banks/'+exam+'/'+t.subject+'/'+t.key;
        patch[base+'/ans_key']=t.ans;patch[base+'/explanation']=explanation;
        const ids=new Set([qid,t.q.q,questionRefId(t.q),t.q.legacy_qid].filter(safeKey).map(id=>id.toUpperCase()));
        for(const id of ids) patch['question_edits/'+t.subject+'/overrides/'+id]={ans_key:t.ans,explanation,optionText,examKey:exam,updatedAt:now};
    }
    // Write the protected exam lookup in the same atomic update as native overrides.
    for(const [path,edit] of Object.entries(patch)){
        const m=/^question_edits\/([^/]+)\/overrides\/([^/]+)$/.exec(path);
        if(m)patch['question_edits/__exam_lookup/overrides/'+exam+'/entries/'+m[1]+'/'+m[2]]=edit;
    }
    patch['question_banks/'+exam+'/__content_revision']=now;
    for(const t of targets){const preview=bank?.__viewer_index?.[t.subject];if(preview?.version===1){for(const [i,e] of Object.entries(preview.entries||{}))if(e?.key===t.key&&e.q===t.q.q)patch['question_banks/'+exam+'/__viewer_index/'+t.subject+'/entries/'+i+'/ans_key']=t.ans;}}
    return {patch,count:targets.length,subjects:[...bySubject.keys()]};
}
// All questions in a curated concept have reciprocal membership. Preserve
// order and keep separate overlapping concepts separate.
export function indexConcepts(clusters,nodeTopics={}) {
    const index={};
    for(const [slug,cluster] of Object.entries(clusters||{})) {
        if(!cluster||!Array.isArray(cluster.qids)) continue;
        const seen=new Set();
        for(const id of cluster.qids) {
            const key=String(id||'').trim().toUpperCase();
            if(!key||seen.has(key)) continue;
            seen.add(key);(index[key] ||= []).push(slug);
        }
    }
    // Existing per-card topic order wins, missing memberships are repaired.
    for(const key of Object.keys(index)) {
        const prior=Array.isArray(nodeTopics[key])?nodeTopics[key]:[];
        index[key]=[...new Set([...prior.filter(s=>index[key].includes(s)),...index[key]])];
    }
    return index;
}
export function uniqueConceptMembers(ids,resolve) {
    const seen=new Set(),out=[];
    for(const id of ids||[]) {
        const q=resolve(id); if(!q) continue;
        const key=questionRefId(q).toUpperCase();
        if(!key||seen.has(key)) continue;
        seen.add(key);out.push(questionRefId(q));
    }
    return out;
}
export function canonicalSubject(value) {
    const key=String(value||'').trim().toLowerCase().replace(/\s+/g,'-');
    const alias={pediatrics:'paediatrics',anesthesiology:'anaesthesia',anesthesia:'anaesthesia',orthopedics:'orthopaedics',psm:'cfm','community-medicine':'cfm','forensic-medicine':'fmt','obstetrics-and-gynaecology':'obg'};
    const subject=alias[key]||key;
    return SUBJECT_KEYS.includes(subject)?subject:null;
}
export const handoffKey=uid=>'medpyq_quiz_handoff_'+uid;
export function storeHandoff(session,local,payload) {
    const entry=JSON.stringify({...payload,savedAt:Date.now()});
    let success=false;
    try {session.setItem('medpyq_quiz_handoff',entry);success=true;} catch {}
    try {local.setItem(handoffKey(payload.uid),entry);success=true;} catch {}
    if(!success) throw new Error('Quiz storage unavailable');
}
export function readHandoff(session,local,uid,now=Date.now()) {
    const candidates=[];
    for(const [store,key] of [[session,'medpyq_quiz_handoff'],[local,handoffKey(uid)]]) {
        try {const p=JSON.parse(store.getItem(key)||'null');if(p?.uid===uid && Number.isFinite(p.savedAt) && now-p.savedAt<86400000)candidates.push(p);} catch {}
    }
    return candidates.sort((a,b)=>b.savedAt-a.savedAt)[0]||null;
}
// Admin-assisted discovery, not automatic clinical classification. Only a
// deliberate named concept is searched; broad chapter tags are not links.
export function findConceptCandidates(anchor,questions,phrase,limit=30) {
    const terms=String(phrase||'').toLowerCase().trim().split(/\s+/).filter(Boolean);
    if(!terms.length||terms.join('').length<3) return [];
    const plain=text=>String(text||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').toLowerCase();
    const anchorId=questionRefId(anchor).toUpperCase(),seen=new Set(),hits=[];
    for(const q of questions||[]) {
        const id=questionRefId(q),key=id.toUpperCase();
        if(!key||key===anchorId||seen.has(key)) continue;
        seen.add(key);
        const stem=plain(q.stem),expl=plain(q.explanation);
        const explicit=plain([q.concept,q.concepts,q.subtopic,q.subtopics].flat().filter(Boolean).join(' '));
        const has=(text)=>terms.every(t=>text.includes(t));
        const score=has(explicit)?3:has(stem)?2:has(expl)?1:0;
        if(score) hits.push({id,exam:q.examKey||examFromId(id),stem:stem.slice(0,160),score});
    }
    return hits.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id,undefined,{numeric:true})).slice(0,limit);
}

export const CORRECTION_LOOKUP='question_edits/__exam_lookup/overrides';
const CORRECTION_MAX_AGE=7*86400000;
export function buildCorrectionLookup(root,now=Date.now()){
 const out=Object.fromEntries(['neet-pg','inicet','fmge','upsc-cms'].map(exam=>[exam,{version:1,builtAt:now}]));
 for(const subject of SUBJECT_KEYS)for(const [id,edit] of Object.entries(root?.[subject]?.overrides||{})){
  const exam=edit?.examKey||examFromId(id);
  if(!Object.hasOwn(out,exam)||!safeKey(id)||!edit||typeof edit!=='object')continue;
  (((out[exam].entries||={})[subject]||={}))[id]=edit;
 }
 return out;
}
export async function readExamCorrections(exams,readPath,now=Date.now()){
 const selected=[...new Set(exams.map(x=>String(x||'').toLowerCase()))];
 if(selected.length&&selected.every(validExam)){
  try {
   const values=await mapLimit(selected,4,async exam=>[exam,await readPath(CORRECTION_LOOKUP+'/'+exam)]);
   if(values.every(([,v])=>v?.version===1&&Number.isFinite(v.builtAt)&&v.builtAt<=now+60000&&now-v.builtAt<=CORRECTION_MAX_AGE)){
    const entries=[];for(const [exam,v] of values)for(const [subject,edits] of Object.entries(v.entries||{}))for(const [id,edit] of Object.entries(edits||{}))if((edit?.examKey||examFromId(id))===exam)entries.push({subject,id,edit});
    return {entries,failed:[]};
   }
  }catch{}
 }
 return readCorrections(subject=>readPath('question_edits/'+subject+'/overrides'));
}
