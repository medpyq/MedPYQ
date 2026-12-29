// Shared display registry only: native question IDs, content, and textbook fields stay intact.
const clean=v=>String(v??'').trim().replace(/\s+/g,' ');
const norm=v=>clean(v).normalize('NFKC').toLowerCase();
const bare=v=>norm(v).replace(/^\d+[a-z]?[.\s]+/,'').replace(/^the\s+/,'').replace(/\s*&\s*/g,' and ');
const title=v=>clean(v).replace(/^\d+[a-z]?[.\s]+/i,'').replace(/^The\s+/,'');
const group=v=>clean(v).replace(/^unit\s+[a-z0-9]+[.:]\s*/i,'').replace(/^part\s+\d+\s*:\s*/i,'')||'Chapters';
const rows=cat=>(Array.isArray(cat)?cat:[]).flatMap(g=>typeof g==='string'?[{unit:'Chapters',chapter:g}]:(g.chapters||[]).map(chapter=>({unit:g.unit,chapter})));
const idFor=(prefix,parts)=>{const s=JSON.stringify(parts);let a=2166136261,b=0x9e3779b9;for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b^s.charCodeAt(i),2246822519);}return prefix+(a>>>0).toString(36)+'_'+(b>>>0).toString(36);};
export const sourceKey=(source,p)=>idFor('s_',[source,norm(p.unit),norm(p.chapter)]);
const surgPG=['Basic Principles & Perioperative Care','Breast & Endocrine Surgery','Breast & Endocrine Surgery','Gastrointestinal & Abdominal Surgery','Urology','Specialty Surgery','Trauma','Hernia & Abdominal Wall','Vascular Surgery','Head & Neck','Skin & Other Surgical Conditions'];
const surgProf=['Basic Principles & Perioperative Care','Paediatric Surgery','Basic Principles & Perioperative Care','Trauma','Orthopaedic Surgery','Skin & Reconstructive Surgery','Head & Neck','Breast & Endocrine Surgery','Cardiothoracic Surgery','Vascular Surgery','Gastrointestinal & Abdominal Surgery','Urology','Transplantation'];
const surgeryAliases={'the breast':'breast','the thyroid gland':'thyroid','the parathyroid glands':'parathyroid','intestinal obstruction':'bowel obstruction','the liver':'liver','the spleen':'spleen','the gallbladder and bile ducts':'gallbladder and bile duct','the oesophagus':'esophagus','the vermiform appendix':'appendix','the abdominal wall, hernia and umbilicus':'hernia','principles of minimal access surgery':'minimally invasive surgery','day case surgery':'day care surgery','traumatic brain injury':'head trauma','burns':'thermal injuries','oral cavity cancer':'oral cancers','disorders of the salivary glands':'salivary glands','plastic and reconstructive surgery':'plastic surgery'};
const aliases={cfm:{'man and medicine: towards health for all':'man and medicine'},anatomy:{'systemic embryology (git, cvs, gut, etc.)':'systemic embryology'}};
function unitFor(subject,source,p){if(subject!=='surgery')return group(p.unit);const k=source==='pg'?/^Unit ([A-K])\./i.exec(p.unit):/^PART (\d+)/i.exec(p.unit);let u=source==='pg'?(k?surgPG[k[1].toUpperCase().charCodeAt(0)-65]:null):(k?surgProf[Number(k[1])-1]:null);
 if(/hernia|abdominal wall/i.test(p.chapter))return 'Hernia & Abdominal Wall';
 if(/liver|spleen|gallbladder|pancrea/i.test(p.chapter)&&!/transplant/i.test(p.chapter))return 'Hepatobiliary, Pancreas & Spleen';
 if(/transplant/i.test(p.chapter))return 'Transplantation';
 if(/minimally invasive|minimal access/i.test(p.chapter))return 'Basic Principles & Perioperative Care';
 if(/plastic|burns|thermal injur/i.test(p.chapter))return 'Skin & Reconstructive Surgery';
 return u||group(p.unit);}
export function buildUnifiedRegistry(subject,pg=[],prof=[],state={}){
 const targets={},mappings={},sources=[],byName=new Map();
 const add=(source,p,unit=unitFor(subject,source,p),label=title(p.chapter))=>{const id=idFor('c_',[subject,source,norm(p.unit),norm(p.chapter)]);if(targets[id]&&targets[id].chapter!==label)throw Error('Curriculum ID collision');targets[id]={id,unit,chapter:label};return id;};
 const register=(source,p,id,review=false)=>{const key=sourceKey(source,p);if(mappings[key]&&mappings[key]!==id)throw Error('Source key collision');mappings[key]=id;sources.push({key,source,...p,seed:id,review});};
 for(const p of rows(pg)){const id=add('pg',p);register('pg',p,id);const k=bare(p.chapter);if(!byName.has(k))byName.set(k,[]);byName.get(k).push(id);}
 for(const p of rows(prof)){const k=bare(p.chapter),alias=subject==='surgery'?Object.entries(surgeryAliases).find(([a])=>bare(a)===k)?.[1]:aliases[subject]?.[k];const ids=byName.get(k)||byName.get(bare(alias||''))||[];if(ids.length===1){register('prof',p,ids[0]);continue;}
 const id=add('prof',p,subject==='surgery'?unitFor(subject,'prof',p):'Needs mapping');register('prof',p,id,subject!=='surgery');}
 // Never collapse distinct targets whose visible names happen to match.
 const overrides=state?.targets||{};for(const [id,t] of Object.entries(overrides)){if(/^c_[a-z0-9_]+$/.test(id)&&clean(t?.unit)&&clean(t?.chapter)&&clean(t.unit).length<=160&&clean(t.chapter).length<=300)targets[id]={id,unit:clean(t.unit),chapter:clean(t.chapter)};}
 for(const [key,id] of Object.entries(state?.mappings||{}))if(Object.hasOwn(targets,id)&&/^s_[a-z0-9_]+$/.test(key))mappings[key]=id;
 const duplicate=new Map();for(const t of Object.values(targets)){const k=norm(t.chapter);duplicate.set(k,(duplicate.get(k)||0)+1);}for(const t of Object.values(targets))if(duplicate.get(norm(t.chapter))>1)t.chapter+=' ['+t.unit+' · '+t.id.slice(-5)+']';
 const fallback=new Map();for(const r of sources){const k=r.source+'|'+norm(r.chapter);if(!fallback.has(k))fallback.set(k,new Set());fallback.get(k).add(mappings[r.key]);}
 function resolve(source,p){const direct=mappings[sourceKey(source,p)],possible=fallback.get(source+'|'+norm(p.chapter));const id=direct||(possible?.size===1?[...possible][0]:null);return targets[id]||{id:idFor('c_',[subject,source,norm(p.unit),norm(p.chapter)]),unit:'Needs classification',chapter:title(p.chapter)+' ['+source.toUpperCase()+']'};}
 return {targets,mappings,sources,resolve};
}
export function projectUnified(q,registry){const native=q.chapterGroups||[],source=q.source.startsWith('prof:')?'prof':'pg',map=new Map();for(const p of native){const t=registry.resolve(source,p);map.set(t.id,{unit:t.unit,chapter:t.chapter,id:t.id,nativeChapter:p.chapter,nativeUnit:p.unit});}const chapterGroups=[...map.values()];return {...q,nativeChapterGroups:native,chapterGroups,chapters:[...new Set(chapterGroups.map(p=>p.chapter))],units:[...new Set(chapterGroups.map(p=>p.unit))]};}
export function chapterValue(questions,unit,chapter){return questions.flatMap(q=>q.chapterGroups||[]).find(p=>p.unit===unit&&p.chapter===chapter)?.id||chapter;}
export function migrateUnifiedSelection(values,questions){return [...new Set(values.flatMap(v=>{const matches=questions.flatMap(q=>q.chapterGroups||[]).filter(p=>p.id===v||p.chapter===v||p.nativeChapter===v).map(p=>p.id);return matches.length?matches:[v];}))];}
export function editRegistry(raw,revision,change){const old=raw||{},rev=Number(old.revision||0);if(rev!==revision)return;const targets={...old.targets},mappings={...old.mappings};if(change.target)targets[change.target.id]=change.target;if(change.source)mappings[change.source]=change.id;return {revision:rev+1,targets,mappings,previous:{targets:old.targets||{},mappings:old.mappings||{}},updatedAt:change.at};}
export function undoRegistry(raw,revision){if(!raw?.previous||Number(raw.revision)!==revision)return;return {revision:revision+1,...raw.previous,updatedAt:Date.now()};}
export const customTarget=(subject,unit,chapter)=>({id:idFor('c_',[subject,'custom',norm(unit),norm(chapter)]),unit:clean(unit),chapter:clean(chapter)});
