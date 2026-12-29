import {createCurriculum,pgChapterGroups,matchesCurriculum} from './curriculum-core.mjs';
import {questionRefId} from './fmge-ids.mjs';
export const EXAM_LABELS={'neet-pg':'NEET-PG',inicet:'INI-CET','upsc-cms':'UPSC CMS',fmge:'FMGE'};
export const COLLEGES=['deoghar','delhi','patna','kalyani','bibinagar','awantipora','bathinda','bhopal','bhubaneswar','bilaspur','darbhanga','gorakhpur','guwahati','jodhpur','madurai','mangalagiri','nagpur','raebareli','raipur','rajkot','rishikesh','vijayawada'];
export const SUBJECT_LABELS={anatomy:'Anatomy',physiology:'Physiology',biochemistry:'Biochemistry',pharmacology:'Pharmacology',microbiology:'Microbiology',pathology:'Pathology',fmt:'Forensic medicine',cfm:'Community medicine',ent:'ENT',ophthalmology:'Ophthalmology',medicine:'Medicine',surgery:'Surgery',obg:'Obstetrics & gynaecology',paediatrics:'Paediatrics',orthopaedics:'Orthopaedics',psychiatry:'Psychiatry',dermatology:'Dermatology',anaesthesia:'Anaesthesia',radiology:'Radiology'};
const aliases={anatomy:['ANAT'],physiology:['PHYSIO'],biochemistry:['BIOCHEM'],pathology:['PATHO'],pharmacology:['PHARMA'],microbiology:['MICRO'],fmt:['FORENSIC'],ophthalmology:['OPHTHAL'],cfm:['PSM'],psychiatry:['PSYCH'],orthopaedics:['ORTHO','ORTHOPEDICS'],medicine:['MED'],surgery:['SURG'],paediatrics:['PEDIATRICS','PEDS'],dermatology:['DERMA'],anaesthesia:['ANESTHESIA'],radiology:['RADIO']};
export function profAliases(subject){return [...new Set([...(subject==='ophthalmology'?['OPHTHAL']:[]),subject.toUpperCase(),...(aliases[subject]||[]),subject,...(aliases[subject]||[]).map(s=>s.toLowerCase())])];}
export function sourceLabel(source){return source.startsWith('prof:')?'AIIMS '+source.slice(5).replace(/^./,c=>c.toUpperCase()):EXAM_LABELS[source]||source;}
const arr=v=>Array.isArray(v)?v:Object.values(v||{});
const strings=v=>Array.isArray(v)?v.map(String).filter(Boolean):typeof v==='string'&&v.trim()?[v.trim()]:[];
const norm=v=>String(v||'').trim().toLowerCase().replace(/^\d+[.\s]+/,'').replace(/\s+/g,' ');
export function progressKey(source,id){return encodeURIComponent(source+'|'+id).replace(/\./g,'%2E');}
export function chapterUnits(curriculum){
 const out=new Map();for(const entry of arr(curriculum)){if(typeof entry==='string')out.set(norm(entry),'Chapters');else for(const ch of arr(entry?.chapters))out.set(norm(ch),String(entry.unit||'Chapters'));}return out;
}
function decorate(q,source,subject,matchedKey,units){
 if(!q||typeof q.stem!=='string'||!q.stem.trim()||typeof q.q!=='string'||!q.q.trim())return null;
 const isProf=source.startsWith('prof:');
 const id=isProf?q.q:questionRefId(q);
 const chapterGroups=isProf?units.classify(q.chapter||'General'):pgChapterGroups(q,units,subject);
 const distinct=[...new Set(chapterGroups.map(p=>p.chapter))];
 const unitNames=[...new Set(chapterGroups.map(p=>p.unit))];
 const options=Array.isArray(q.options)?q.options.map(String):[];
 return {...q,img:q.img||q.image||'',id,key:progressKey(source,id),source,subject,matchedKey,chapters:distinct,units:unitNames,chapterGroups,options,kind:options.length>=2?'MCQ':'Theory',batch:strings(isProf?q.examBatch:q.year_paper||q.exam).join(' / ')};
}
export function normalizeProf(bank,col,subject,key,reference=[]){const raw=Array.isArray(bank)?bank:bank?.qnaData,units=createCurriculum(reference,bank?.curriculumData);return Object.entries(raw||{}).map(([bankRecordKey,q])=>{const decorated=decorate(q,'prof:'+col,subject,key,units);return decorated?{...decorated,bankRecordKey}:null;}).filter(Boolean);}
export function normalizePG(bank,exam,subject,curriculum){const units=createCurriculum(curriculum);return arr(bank).map(q=>decorate(q,exam,subject,subject,units)).filter(Boolean);}
export function dedupeQuestions(list){const seen=new Set();return list.filter(q=>q&&!seen.has(q.key)&&seen.add(q.key));}
export function filterQuestions(list,{query='',sources=[],chapters=[],units=[],batches=[],kind='all',status='all',tag='',years=[]}={},progress={}){
 const needle=query.trim().toLowerCase();
 return list.filter(q=>(!needle||[q.id,q.stem,...q.chapters,...(q.nativeChapterGroups||[]).map(p=>p.chapter),q.batch,sourceLabel(q.source)].join(' ').toLowerCase().includes(needle))
 &&(!tag||(q.approvedTags||[]).some(t=>t.title.toLowerCase()===tag.toLowerCase()))&&(!years.length||years.includes(q.year))&&(kind==='all'||q.kind===kind)&&(!sources.length||sources.includes(q.source))&&matchesCurriculum(q,units,chapters)&&(!batches.length||batches.includes(q.batch))
 &&(status==='all'||status==='saved'||(status==='unattempted'?!['correct','wrong'].includes(progress[q.key]?.state):status==='unseen'?!progress[q.key]:progress[q.key]?.state===status)));
}
export function navigatorState(progress,elapsed,visible){return !progress&&visible&&elapsed>=2000?{state:'read'}:progress||null;}

