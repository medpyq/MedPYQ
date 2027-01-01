import {EXAM_LABELS,SUBJECT_LABELS,sourceLabel} from './combined-study.mjs';
const safeSource=s=>Object.hasOwn(EXAM_LABELS,s)||/^prof:[a-z0-9_-]{1,40}$/.test(s);
const strings=(a,max=100)=>Array.isArray(a)?[...new Set(a.filter(v=>typeof v==='string'&&v.length<=300))].slice(0,max):[];
export function validSelection(raw){
 if(!raw||!Object.hasOwn(SUBJECT_LABELS,raw.subject))return null;
 const sources=strings(raw.sources,30).filter(safeSource);if(!sources.length)return null;
 return {subject:raw.subject,sources,units:strings(raw.units),chapters:strings(raw.chapters,1000),batches:strings(raw.batches),years:strings(raw.years),kind:['MCQ','Theory'].includes(raw.kind)?raw.kind:'all',status:['all','unseen','read','left','correct','wrong','saved','unattempted'].includes(raw.status)?raw.status:'all',tag:typeof raw.tag==='string'?raw.tag.slice(0,300):'',query:typeof raw.query==='string'?raw.query.slice(0,300):''};
}
// Display a readable summary, never internal curriculum identifiers.
export function resumeSelectionDetail(raw){
 const s=validSelection(raw);if(!s)return '';
 const n=s.chapters.length||s.units.length;
 if(n){const type=s.chapters.length?'chapter':'unit';return n+' '+type+(n===1?'':'s')+' selected';}
 return s.sources.map(sourceLabel).join(' · ');
}
export function selectionFromURL(params){
 return validSelection({subject:params.get('subject'),sources:params.getAll('source'),units:params.getAll('unit'),chapters:params.getAll('chapter'),batches:params.getAll('batch'),years:params.getAll('year'),status:params.get('status'),kind:params.get('kind'),tag:params.get('tag'),query:params.get('q')});
}
export function selectionURL(input){
 const s=validSelection(input);if(!s)return 'combined-study.html';
 const p=new URLSearchParams({combined:'1',subject:s.subject,status:s.status,q:s.query});
 if(s.tag)p.set('tag',s.tag);
 if(s.kind!=='all')p.set('kind',s.kind);
 for(const [k,v] of [['source',s.sources],['unit',s.units],['chapter',s.chapters],['batch',s.batches],['year',s.years]])for(const x of v)p.append(k,x);
 return 'viewer.html?'+p;
}
export const sameSelection=(a,b)=>selectionURL(a)===selectionURL(b);
export const isProf=q=>typeof q?.source==='string'&&q.source.startsWith('prof:');
// Native PG IDs remain intact; professional question IDs are isolated by college and bank.
export function viewerId(q){
 if(!isProf(q))return q.id;
 return 'PROF_'+Array.from(new TextEncoder().encode(JSON.stringify([q.source,q.matchedKey,q.id])),x=>x.toString(16).padStart(2,'0')).join('');
}
export function originalProfURL(q){const subject=q.subject==='ophthalmology'?'ophthal':q.subject;const p=new URLSearchParams({college:q.source.slice(5)});const edition=String(q.matchedKey).match(/_(ED\d+)$/i)?.[1];if(edition)p.set('version',edition.toLowerCase());return 'https://mbbsprofsprep.github.io/MBBS-PROFS-PREP/'+subject+'-review.html?'+p;}

