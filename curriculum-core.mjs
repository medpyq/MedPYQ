// Read-only curriculum projections. No question content, ID, or progress writes.
const list=v=>Array.isArray(v)?v:typeof v==='string'?[v]:v&&typeof v==='object'?Object.values(v):[];
const clean=v=>String(v??'').trim().replace(/\s+/g,' ');
const norm=v=>clean(v).normalize('NFKC').toLowerCase();
const bare=v=>norm(v).replace(/^\d+[a-z]?[.\s]+/,'').replace(/^the\s+/,'');
export const REVIEW='Needs classification';
export const natural=(a,b)=>String(a).localeCompare(String(b),undefined,{numeric:true,sensitivity:'base'});
const unknownUnit=u=>/^(additional chapters|other chapters|uncategorized|needs mapping|needs classification)$/i.test(u);
const unitSort=(a,b)=>Number(unknownUnit(a))-Number(unknownUnit(b))||natural(a,b);
function rows(catalog){return list(catalog).flatMap(g=>typeof g==='string'?[{unit:'Chapters',chapter:clean(g)}]:list(g?.chapters).map(c=>({unit:clean(g.unit)||'Chapters',chapter:clean(c)}))).filter(r=>r.chapter);}
function index(catalog){const m=new Map();for(const r of rows(catalog)){if(unknownUnit(r.unit))continue;for(const k of new Set([norm(r.chapter),bare(r.chapter)])){if(!m.has(k))m.set(k,[]);m.get(k).push(r);}}return m;}
function unique(m,k){const a=m.get(k)||[],sig=new Map(a.map(r=>[norm(r.unit)+'|'+norm(r.chapter),r]));return sig.size===1?[...sig.values()][0]:null;}
const groupPairs=pairs=>{const m=new Map();for(const p of pairs){if(!p?.chapter||!p.unit)continue;if(!m.has(p.unit))m.set(p.unit,new Set());m.get(p.unit).add(p.chapter);}return [...m].sort((a,b)=>unitSort(a[0],b[0])).map(([unit,cs])=>({unit,chapters:[...cs].sort(natural)}));};
export function createCurriculum(reference=[],native=[]){
 const primary=index(reference),secondary=index(native);
 const lookup=v=>unique(primary,norm(v))||unique(secondary,norm(v))||unique(primary,bare(v))||unique(secondary,bare(v));
 function split(v){const s=clean(v);if(!s)return [];const parts=s.split(/\s+\/\s+/).map(clean).filter(Boolean);if(parts.length>1&&parts.every(x=>lookup(x)||/^\d+[a-z]?\.\s/i.test(x)))return parts;if(lookup(s))return [s];const comma=s.split(/,\s*/).map(clean).filter(Boolean);return comma.length>1&&comma.every(x=>lookup(x))?comma:[s];}
 function classify(values){const pairs=new Map();for(const raw of list(values).filter(x=>typeof x==='string'))for(const v of split(raw)){const r=lookup(v)||{unit:REVIEW,chapter:v};pairs.set(norm(r.unit)+'|'+norm(r.chapter),r);}return [...pairs.values()].sort((a,b)=>unitSort(a.unit,b.unit)||natural(a.chapter,b.chapter));}
 function catalog(extra=[]){const initial=[...rows(reference),...rows(native)].flatMap(r=>classify([r.chapter]));return groupPairs([...initial,...extra]);}
 return {classify,catalog};
}
export function questionGroups(questions){return groupPairs(questions.flatMap(q=>q.chapterGroups||[]));}
export function chapterParts(value,curriculum){return curriculum.classify(value).map(r=>r.chapter);}
export function projectProfBank(bank,reference=[]){const c=createCurriculum(reference,bank.curriculumData),all=[];const qnaData=list(bank.qnaData).map(q=>{const p=c.classify(q.chapter||'General');all.push(...p);return {...q,chapter:p.map(r=>r.chapter),chapterGroups:p};});return {...bank,curriculumData:c.catalog(all),qnaData};}
export function pgChapterGroups(q,c,subject){const vals=[...list(q.topic),...list(q.subject)].filter(x=>typeof x==='string'&&x.trim()&&norm(x)!==norm(subject));return c.classify(vals.length?vals:['General']);}
export function countPairs(questions){const chapters=new Map(),units=new Map(),pairs=new Map();for(const q of questions){const groups=q.chapterGroups||[];const seenC=new Set(),seenU=new Set(),seenP=new Set();for(const {chapter,unit} of groups){seenC.add(chapter);seenU.add(unit);seenP.add(unit+'\u0000'+chapter);}for(const [set,map] of [[seenC,chapters],[seenU,units],[seenP,pairs]])for(const key of set)map.set(key,(map.get(key)||0)+1);}return {chapters,units,pairs};}

export function matchesCurriculum(q,units=[],chapters=[]){if(!Array.isArray(q.chapterGroups))return (!units.length||units.some(u=>q.units?.includes(u)))&&(!chapters.length||chapters.some(c=>q.chapters?.includes(c)));return (!units.length&&!chapters.length)||q.chapterGroups.some(p=>(!units.length||(units.includes(p.unit)||units.includes(p.nativeUnit)))&&(!chapters.length||chapters.includes(p.chapter)||chapters.includes(p.id)||chapters.includes(p.nativeChapter)));}
export function migrateChapters(selected,groups){const c=createCurriculum(groups);return [...new Set(selected.flatMap(v=>c.classify(v).map(p=>p.chapter)))];}
