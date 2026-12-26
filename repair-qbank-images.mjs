#!/usr/bin/env node
// One-off MedPYQ subject-QBank image reconciliation. Node 20+, authenticated Firebase CLI.
// Run from the MedPYQ repository: node repair-qbank-images.mjs [--apply]
import {spawnSync} from 'node:child_process';
import {readdirSync,readFileSync,writeFileSync,mkdtempSync} from 'node:fs';
import {homedir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=dirname(fileURLToPath(import.meta.url));
const exams=['neet-pg','inicet','upsc-cms'],project='medpyq-elearning',instance='medpyq-elearning-default-rtdb';
const apply=process.argv.includes('--apply');
const questionImages=process.argv.includes('--question-images');
const mededOnly=process.argv.includes('--meded-figures');
// Original MedEd question images, plus the explicitly authorized N1943 replacement.
const mededFigures={
  "N364": [
    "Identify the grade of the condition given in the image below",
    "https://static.pw.live/5eb393ee95fab7468a79d189/QBG/b36fa317-45fd-41b5-b804-c4f2b1369dd8.png"
  ],
  // N1943: MedEd has no original image. Replacement: CDC/Dr. Edwin P. Ewing, Jr.
  // Public domain (CC0); source: https://commons.wikimedia.org/wiki/File:Gross_pathology_of_alcoholic_liver_cirrhosis.jpg
  "N1943": [
    "Which of the following criteria is used to assess the prognosis of the liver condition as represented in the picture below",
    "https://upload.wikimedia.org/wikipedia/commons/2/2c/Gross_pathology_of_alcoholic_liver_cirrhosis.jpg"
  ],
  "IN76": [
    "What is shown in the below image",
    "https://static.pw.live/5eb393ee95fab7468a79d189/QBG/fd0197da-aee5-4763-8517-dee67e5e4c59.png"
  ],
  "IN125": [
    "prior genital ulcer",
    "https://static.pw.live/5eb393ee95fab7468a79d189/QBG/d292ec08-2d1f-4382-9d07-f8c6f35e5b50.png"
  ],
  "IN126": [
    "tinea nigra",
    "https://static.pw.live/5eb393ee95fab7468a79d189/QBG/6dae8798-43fc-4ef9-acfd-1dfefa4969a9.png"
  ],
  "IN139": [
    "recurrent seizures without fever",
    "https://static.pw.live/5eb393ee95fab7468a79d189/QBG/9e137871-17f1-4cef-972d-5916ea99641e.png"
  ],
  "IN140": [
    "loss of haustrae",
    "https://static.pw.live/5eb393ee95fab7468a79d189/QBG/88c45b92-a0f6-49af-9e8d-2fd4522b65ab.png"
  ],
  "IN365": [
    "compound given in the image",
    "https://static.pw.live/5eb393ee95fab7468a79d189/QBG/d0cf196d-6f5f-4377-a11f-11ce2d8c0e90.png"
  ],
  "IN370": [
    "posterior end of the marked structure",
    "https://static.pw.live/5eb393ee95fab7468a79d189/QBG/d8efab3f-fbc8-4091-a7a7-4c5109e12f1a.jpg"
  ],
  "IN383": [
    "mechanism responsible for the release of secretions",
    "https://static.pw.live/5eb393ee95fab7468a79d189/QBG/5c74e79a-7442-4e6b-b677-6623491ce25b.jpg"
  ],
  "IN865": [
    "pedigree chart depicted below",
    "https://d2bps9p1kiy4ka.cloudfront.net/5b09189f7285894d9130ccd0/s5x09vp7zqxgskwsmw8fl9qc5.PNG"
  ]
};
const mededUrls=new Set(Object.values(mededFigures).map(([,url])=>url));
if(mededOnly&&(questionImages||process.argv.includes('--retry-report')))throw Error('Use --meded-figures separately.');
const qidArg=process.argv.indexOf('--qid');
const onlyQid=qidArg<0?null:String(process.argv[qidArg+1]||'').trim().toUpperCase();
if(qidArg>=0&&!/^[A-Z0-9_-]+$/.test(onlyQid))throw Error('Invalid --qid');
if(questionImages&&process.argv.includes('--retry-report'))throw Error('Use --question-images by itself to clean all explanations and audit question images.');
const retryArg=process.argv.indexOf('--retry-report');
const retry=retryArg<0?null:JSON.parse(readFileSync(process.argv[retryArg+1],'utf8'));
const retryFields=new Map();
if(retry){
 if(!Array.isArray(retry.issues))throw Error('Invalid retry report');
 for(const x of retry.issues.filter(x=>/unverified-network|unverified-http-400/.test(x.reason))){
  const k=[x.exam,x.subject,x.key].join('/');
  if(!retryFields.has(k))retryFields.set(k,new Set());
  retryFields.get(k).add(x.field.split('/')[0]);
 }
 console.log('Retrying '+retryFields.size+' records with previously unverified image URLs.');
}
const out=mkdtempSync(join(homedir(),'medpyq-image-audit-'));
const safeKey=s=>typeof s==='string'&&s.length>0&&!/[.#$/\[\]\x00-\x1f\x7f]/.test(s);
const fileExam=n=>/^neet(?:-pg|pg)-.*\.json$/i.test(n)?'neet-pg':/^inicet-.*\.json$/i.test(n)?'inicet':/^cms-.*\.json$/i.test(n)?'upsc-cms':null;
const norm=s=>String(s??'').replace(/<img\b[^>]*>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/gi,'&').replace(/\s+/g,' ').trim().toLowerCase();
const id=q=>String(q?.q??'').trim().toUpperCase();
const tags=s=>[...String(s??'').matchAll(/<img\b[^>]*>/gi)].map(m=>({tag:m[0],start:m.index,src:m[0].match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i)?.slice(1).find(x=>x!==undefined)||''}));
const clean=s=>String(s??'').trim().replace(/&amp;|&#38;|&#x26;/gi,'&').replace(/^https(?=\/\/)/i,'https:').replace(/^https:\/(?!\/)/i,'https://').replace(/^http(?=\/\/)/i,'http:').replace(/^http:\/(?!\/)/i,'http://');
const blank=s=>!clean(s)||/^(?:null|undefined|none|#|about:blank|n\/a)$/i.test(clean(s));
const hostAllowed=u=>u.protocol==='https:'&&!u.username&&!u.password&&(
  mededUrls.has(u.href)||/^(?:blogger\.googleusercontent\.com|[a-z0-9-]+\.bp\.blogspot\.com|(?:lh[0-9]+|[a-z0-9-]+)\.googleusercontent\.com|medpyq\.github\.io|cdn\.jsdelivr\.net|raw\.githubusercontent\.com|firebasestorage\.googleapis\.com)$/i.test(u.hostname));
const checked=new Map();
let probeCount=0;
async function probe(value){
 const src=clean(value);if(blank(src))return 'missing';
 if(checked.has(src))return checked.get(src);
 const p=(async()=>{
  let u;try{u=new URL(src);}catch{return 'malformed';}
  if(!hostAllowed(u))return 'unverified-host';
  const original=u;
  for(let attempt=0;attempt<2;attempt++){
  u=original;
  try{
   for(let redirect=0;redirect<=3;redirect++){
    const r=await fetch(u,{redirect:'manual',headers:u.hostname==='upload.wikimedia.org'?{'Accept':'image/*','User-Agent':'MedPYQ-ImageRepair/1.0 (https://github.com/medpyq/MedPYQ)'}:attempt===0&&!retry&&!questionImages?{Range:'bytes=0-127'}:{'Accept':'image/*','Connection':'close'},signal:AbortSignal.timeout(15000)});
    if([301,302,303,307,308].includes(r.status)){await r.body?.cancel().catch(()=>{});const dest=r.headers.get('location');if(!dest)return 'unverified-redirect';u=new URL(dest,u);if(!hostAllowed(u))return 'unverified-redirect';continue;}
    if(r.status===404||r.status===410){await r.body?.cancel().catch(()=>{});return 'broken-'+r.status;}
    if(!r.ok){await r.body?.cancel().catch(()=>{});return 'unverified-http-'+r.status;}
    const type=r.headers.get('content-type')||'';
    const reader=r.body?.getReader();let bytes;
    try{bytes=(await reader?.read())?.value;}finally{await reader?.cancel().catch(()=>{});}
    if(!bytes?.length)return 'unverified-empty';
    const b=Buffer.from(bytes),ascii=b.subarray(0,128).toString('utf8');
    const image=b[0]===255&&b[1]===216 || b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) || /^GIF8[79]a/.test(ascii) || ascii.slice(0,4)==='RIFF'&&ascii.slice(8,12)==='WEBP' || /^image\/svg\+xml/i.test(type)&&/<svg|<\?xml/.test(ascii) || /^image\/(?:avif|heic)/i.test(type)&&ascii.includes('ftyp') || /^image\/bmp/i.test(type)&&ascii.startsWith('BM');
    return image?'ok':/^image\//i.test(type)?'unverified-image-format':'broken-not-image';
   }
   return 'unverified-redirect';
  }catch{if(attempt===1)return 'unverified-network';await new Promise(resolve=>setTimeout(resolve,700));}
  }
  return 'unverified-network';
 })().finally(()=>{if(++probeCount%100===0)console.log('Checked '+probeCount+' distinct remote image URLs');});checked.set(src,p);return p;
}
const repairable=s=>s==='missing'||s==='malformed'||s.startsWith('broken-')||s==='unverified-http-400';
function firebase(args){
 const r=spawnSync('firebase',[...args,'--project',project,'--instance',instance,'--non-interactive','--json'],{encoding:'utf8',maxBuffer:128*1024*1024});
 if(r.error||r.status!==0)throw Error('Firebase CLI failed: '+args[0]+' '+args[1]+'; confirm Cloud Shell is authenticated. '+String(r.stderr||r.stdout||r.error).slice(0,500));
 return r.stdout;
}
// Some Firebase CLI releases print the raw JSON followed by a JSON status
// envelope, even with --json. Parse complete top-level objects without
// splitting on newlines inside formatted output or braces inside strings.
function jsonDocuments(stdout){
 const text=stdout.trim().replace(/^\uFEFF/,'');
 try{return [JSON.parse(text)];}catch{}
 const docs=[];let start=-1,depth=0,inString=false,escaped=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(start<0){
   if(/\s/.test(c))continue;
   if(c!=='{'&&c!=='[')throw Error('Unexpected text in Firebase JSON output (offset '+i+'). No writes performed.');
   start=i;depth=1;continue;
  }
  if(inString){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')inString=false;continue;}
  if(c==='"'){inString=true;continue;}
  if(c==='{'||c==='[')depth++;
  if(c==='}'||c===']')depth--;
  if(depth===0){docs.push(JSON.parse(text.slice(start,i+1)));start=-1;}
 }
 if(start!==-1||!docs.length)throw Error('Incomplete Firebase JSON output. No writes performed.');
 return docs;
}
function readBank(exam){
 const docs=jsonDocuments(firebase(['database:get','/question_banks/'+exam]));
 const candidates=docs.map(raw=>raw?.status==='success'?raw.result:raw).map(x=>{if(typeof x!=='string')return x;try{return JSON.parse(x);}catch{return null;}});
 const isBank=d=>d&&typeof d==='object'&&!Array.isArray(d)&&Object.values(d).some(v=>v&&typeof v==='object'&&Object.values(v).some(q=>q&&typeof q==='object'&&id(q)&&typeof q.stem==='string'));
 const d=candidates.find(isBank);
 if(!d)throw Error('Unexpected or empty subject bank: '+exam);
 return d;
}
const sources=new Map(),papers=[];
for(const f of readdirSync(root).filter(n=>fileExam(n))){
 const exam=fileExam(f),arr=JSON.parse(readFileSync(join(root,f),'utf8'));if(!Array.isArray(arr))continue;
 papers.push(f);for(const q of arr){if(!id(q)||!norm(q.stem))continue;const k=exam+'/'+id(q);if(!sources.has(k))sources.set(k,[]);sources.get(k).push({q,paper:f});}
}
if(!papers.length)throw Error('Run from the repository containing the exam test JSONs.');
console.log('Loaded '+papers.length+' reference test JSONs (read-only).');
function matched(exam,q){
 return (sources.get(exam+'/'+id(q))||[]).filter(v=>norm(v.q.stem)===norm(q.stem)&&(!q.year_paper||!v.q.year_paper||norm(v.q.year_paper)===norm(q.year_paper)));
}
const imageHint=s=>/\b(?:image|picture|photograph|figure|diagram|radiograph|x[- ]?ray|ct scan|mri|micrograph|ecg|tracing|chart|graph)\s+(?:given|shown|below|above|depicted|provided|attached)|\b(?:given|shown|following|below|above|depicted|provided|attached)\s+(?:image|picture|photograph|figure|diagram|radiograph|x[- ]?ray|ct scan|mri|micrograph|ecg|tracing|chart|graph)\b|\b(?:arrow[- ]marked|marked structure|arrow points)\b/i.test(norm(s));
const patch={},old={},issues=[],changed=[],counts={};
const livePeers=new Map();
function issue(loc,field,reason,extra={}){issues.push({...loc,field,reason,...extra});}
function change(loc,field,before,after,reason,paper){
 if(before===after)return;
 const k=loc.exam+'/'+loc.subject+'/'+loc.key+'/'+field;
 if(Object.hasOwn(patch,k)&&patch[k]!==after)throw Error('Conflicting patch '+k);
 patch[k]=after;old[k]=before===undefined?null:before;changed.push({...loc,field,reason,paper});
}
function removeBlankExplanationImages(html){
 // Keep all surrounding explanation wording and any lazy-loading images.
 return html.replace(/<img\b[^>]*>/gi,tag=>{
  if(/\s(?:data-src|data-original|data-lazy-src|srcset|data-srcset|data-lazy)\s*=/i.test(tag))return tag;
  const src=tag.match(/\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i)?.slice(1).find(v=>v!==undefined);
  return blank(src)?'':tag;
 });
}
async function choose(cands){
 const preferred=cands.filter(v=>!String(v.paper||'').startsWith('live subject:')&&typeof v.src==='string'&&!blank(v.src));
 if(preferred.length)cands=preferred;
 const urls=[...new Set(cands.filter(v=>typeof v.src==='string').map(v=>clean(v.src)).filter(x=>!blank(x)))];
 if(urls.length!==1)return {reason:urls.length?'conflicting test images':'no matching test image'};
 const src=urls[0],state=await probe(src);
 return state==='ok'?{src,paper:cands.find(v=>clean(v.src)===src)?.paper}:{reason:'reference image '+state};
}
async function chooseMain(cands){
 const actual=cands.filter(v=>v.src&&typeof v.src==='object');
 if(!actual.length)return choose(cands);
 // Restore a multi-figure stem only if a single ordered source list is agreed.
 const preferred=cands.filter(v=>!String(v.paper||'').startsWith('live subject:')&&!blank(v.src));
 const pool=preferred.length?preferred:cands.filter(v=>!blank(v.src));
 if(pool.some(v=>typeof v.src!=='object'))return {reason:'conflicting single and multiple reference figures'};
 const lists=pool.map(v=>Object.keys(v.src).filter(k=>/^\d+$/.test(k)).sort((a,b)=>Number(a)-Number(b)).map(k=>clean(v.src[k])));
 const distinct=[...new Set(lists.map(v=>JSON.stringify(v)))];
 if(distinct.length!==1||!lists[0]?.length||lists[0].some(blank))return {reason:'conflicting reference image lists'};
 for(const src of lists[0]){const status=await probe(src);if(status!=='ok')return {reason:'reference image '+status};}
 return {src:lists[0],paper:pool[0].paper};
}
async function inspectHtml(loc,field,content,cands){
 if(typeof content!=='string')return;
 const a=tags(content);
 if(!a.length){
  const exact=cands.filter(v=>typeof v.content==='string'&&tags(v.content).length&&v.content.replace(/<img\b[^>]*>/gi,'')===content);
  if(!exact.length)return;
  const layouts=[...new Set(exact.map(v=>v.content.replace(/<img\b[^>]*>/gi,'<IMG>')))];
  if(layouts.length!==1){issue(loc,field,'conflicting missing inline image placement');return;}
  const imageCount=tags(exact[0].content).length,valid=[];
  for(let i=0;i<imageCount;i++){
   const selected=await choose(exact.map(v=>({src:tags(v.content)[i].src,paper:v.paper})));
   if(!selected.src){issue(loc,field,selected.reason,{imageIndex:i+1});return;}valid.push(selected.src);
  }
  let j=0;const restored=exact[0].content.replace(/<img\b[^>]*>/gi,()=>setSrc('<img alt="Medical figure">',valid[j++]));
  change(loc,field,content,restored,'restore missing inline image at identical text position',exact.map(v=>v.paper).join(', '));return;
 }
 const pool=cands.filter(v=>norm(v.content)===norm(content)&&tags(v.content).length===a.length);
 let result=content;
 for(let i=a.length-1;i>=0;i--){
  const t=a[i],status=await probe(t.src);
  if(status==='ok'){if(clean(t.src)!==t.src){const tag=setSrc(t.tag,clean(t.src));result=result.slice(0,t.start)+tag+result.slice(t.start+t.tag.length);}continue;}
  if(!repairable(status)){issue(loc,field,status,{imageIndex:i+1,src:t.src});continue;}
  const selected=await choose(pool.map(v=>({src:tags(v.content)[i].src,paper:v.paper})));
  if(!selected.src){issue(loc,field,selected.reason,{imageIndex:i+1,currentStatus:status,src:t.src});continue;}
  const tag=setSrc(t.tag,selected.src);result=result.slice(0,t.start)+tag+result.slice(t.start+t.tag.length);
 }
 if(result!==content)change(loc,field,content,result,'repair existing inline image source',pool.map(v=>v.paper).join(', '));
}
function setSrc(tag,src){
 const val=src.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
 const re=/\bsrc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i;
 return re.test(tag)?tag.replace(re,()=> 'src="'+val+'"'):tag.replace(/<img\b/i,'<img src="'+val+'"');
}
async function inspect(exam,subject,key,q){
 const loc={exam,subject,key,qid:id(q),year:q.year_paper??''};
 const testMatches=matched(exam,q);
 if(mededOnly){
  const candidate=mededFigures[id(q)];
  if(!candidate||exam!==(id(q).startsWith('IN')?'inicet':'neet-pg'))return;
  const [hint,src]=candidate;
  if(!testMatches.length||!norm(q.stem).includes(norm(hint))){issue(loc,'img','MedEd source stem or test reference mismatch');return;}
  if(tags(q.stem).some(t=>!blank(t.src))){issue(loc,'img','existing inline figure; unchanged');return;}
  if(q.img&&typeof q.img==='object'){issue(loc,'img','existing multi-figure value; unchanged');return;}
  const status=await probe(q.img);
  if(status==='ok')return;
  if(!repairable(status)){issue(loc,'img','existing figure not confirmed broken',{currentStatus:status});return;}
  const replacement=id(q)==='N1943';
  const sourceStatus=await probe(src);
  if(sourceStatus!=='ok'){issue(loc,'img',(replacement?'CC0 replacement figure ':'original MedEd figure ')+sourceStatus);return;}
  change(loc,'img',q.img,src,replacement?'CC0 representative liver cirrhosis figure (not original exam image)':'original MedEd question figure',replacement?'CDC/Dr. Edwin P. Ewing, Jr.; CC0; https://commons.wikimedia.org/wiki/File:Gross_pathology_of_alcoholic_liver_cirrhosis.jpg':'MedEd PYQ solutions');
  return;
 }
 const peers=(livePeers.get(exam+'/'+id(q))||[]).filter(v=>v.q!==q&&norm(v.q.stem)===norm(q.stem)&&norm(v.q.year_paper)===norm(q.year_paper));
 const m=[...testMatches,...peers],fields=retry?retryFields.get([exam,subject,key].join('/')):null;
 if(questionImages&&typeof q.explanation==='string'){
  const cleaned=removeBlankExplanationImages(q.explanation);
  if(cleaned!==q.explanation)change(loc,'explanation',q.explanation,cleaned,'remove empty explanation image placeholder','live bank');
 }
 const needs=field=>!retry||fields?.has(field);
 // Some imported questions use figures exclusively as their answer options.
 // A malformed stem URL may be a copy of an option's HTML, not a missing
 // question figure. Remove it only if the original test has no stem figure
 // and every live option image matches the same test option in order.
 const liveOptionImages=Object.values(q.options||{}).map(o=>tags(o).map(t=>clean(t.src)));
 const optionOnly=testMatches.length>0&&liveOptionImages.length>0&&liveOptionImages.every(a=>a.length&&a.every(src=>!blank(src)))&&testMatches.every(v=>blank(v.q.img)&&!tags(v.q.stem).length&&JSON.stringify(Object.values(v.q.options||{}).map(o=>tags(o).map(t=>clean(t.src))))===JSON.stringify(liveOptionImages));
 const duplicateOptionMarkup=optionOnly&&typeof q.img==='string'&&liveOptionImages.flat().some(src=>q.img.startsWith(src)&&/^\s*['"]\s+(?:onclick|class|style|alt|width|height)\s*=/i.test(q.img.slice(src.length)));
 if(needs('img')&&duplicateOptionMarkup){
  change(loc,'img',q.img,'','remove malformed duplicate of existing answer-option figure',testMatches[0].paper);
 }else if(needs('img')&&!(optionOnly&&blank(q.img))){
 const multi=q.img&&typeof q.img==='object';
 if(multi){
  // Firebase stores a multi-figure question as an array or numbered object.
  for(const [k,src] of Object.entries(q.img)){
   if(!safeKey(k)||typeof src!=='string')continue;
   const status=await probe(src);
   if(status==='ok'){
    if(clean(src)!==src)change(loc,'img/'+k,src,clean(src),'normalize image URL','live bank');
   }else if(repairable(status)){
    const candidates=m.filter(v=>v.q.img&&typeof v.q.img==='object'&&Object.keys(v.q.img).length===Object.keys(q.img).length).map(v=>({src:v.q.img[k],paper:v.paper}));
    const selected=await choose(candidates);
    if(selected.src)change(loc,'img/'+k,src,selected.src,'verified matching test figure',selected.paper);
    else issue(loc,'img/'+k,selected.reason,{currentStatus:status,src});
   }else issue(loc,'img/'+k,status,{src});
  }
 }else{
 const s=await probe(q.img);
 if(s==='ok'&&clean(q.img)!==q.img)change(loc,'img',q.img,clean(q.img),'trim or decode existing image URL','live bank');
 else if(s!=='ok'){
  if(!repairable(s)){issue(loc,'img',s,{src:q.img});}
  else{
   const selected=await chooseMain(m.map(v=>({src:v.q.img,paper:v.paper})));
   if(selected.src && !(blank(q.img)&&tags(q.stem).some(t=>!blank(t.src))))change(loc,'img',q.img,selected.src,'verified same-ID and same-stem test image',selected.paper);
   else if(!blank(q.img)||imageHint(q.stem)||m.some(v=>!blank(v.q.img)))issue(loc,'img',selected.reason||'inline stem figure already present',{currentStatus:s,src:q.img??''});
  }
 }
 }
 }
 for(const field of questionImages?['stem']:['stem','explanation'])if(needs(field))await inspectHtml(loc,field,q[field],m.map(v=>({content:v.q[field],paper:v.paper})));
 if(needs('options')&&(Array.isArray(q.options)||q.options&&typeof q.options==='object')){
  for(const [i,option] of Object.entries(q.options)){if(!safeKey(i))continue;await inspectHtml(loc,'options/'+i,option,m.flatMap(v=>Object.values(v.q.options||{}).filter(o=>norm(o)===norm(option)).map(o=>({content:o,paper:v.paper}))));}
 }
}
async function runPool(tasks,limit=8){let i=0;await Promise.all(Array.from({length:limit},async()=>{while(i<tasks.length){const f=tasks[i++];await f();}}));}
for(const exam of mededOnly?['neet-pg','inicet']:exams){
 console.log('Reading live subject bank: '+exam);
 const bank=readBank(exam),tasks=[];
 livePeers.clear();
 for(const [subject,records] of Object.entries(bank))if(records&&typeof records==='object')for(const q of Object.values(records))if(q&&typeof q==='object'&&id(q)&&typeof q.stem==='string'){const k=exam+'/'+id(q);if(!livePeers.has(k))livePeers.set(k,[]);livePeers.get(k).push({q,paper:'live subject:'+subject});}
 for(const [subject,records] of Object.entries(bank)){
  if(!safeKey(subject)||!records||typeof records!=='object')continue;
  for(const [key,q] of Object.entries(records)){
   if(!safeKey(key)||!q||typeof q!=='object'||!id(q)||typeof q.stem!=='string')continue;
   if((!mededOnly||Object.hasOwn(mededFigures,id(q)))&&(!onlyQid||id(q)===onlyQid)&&(!retry||retryFields.has([exam,subject,key].join('/'))))tasks.push(()=>inspect(exam,subject,key,q));
  }
 }
 if(!tasks.length){if(retry||onlyQid){counts[exam]=0;continue;}throw Error('No records recognized in '+exam+'; aborting without writes.');}
 counts[exam]=tasks.length;console.log('Auditing '+tasks.length+' records in '+exam);await runPool(tasks,retry||questionImages?4:8);
}
const write=(name,data)=>writeFileSync(join(out,name),JSON.stringify(data,null,2),{mode:0o600});
write('report.json',{counts,referencePapers:papers,changed,issues,questionImagesOnly:questionImages});write('patch.json',patch);write('original-image-fields.json',old);
console.log(JSON.stringify({counts,referencePapers:papers.length,proposedImageFields:Object.keys(patch).length,unresolved:issues.length,reportDirectory:out},null,2));
if(!apply||!Object.keys(patch).length){console.log(apply?'No confirmed repairs to apply.':'Audit only. Use --apply to repeat the scan and write confirmed repairs.');process.exit(0);}
// Re-read before writing and abort if any image text field has been edited since the audit.
for(const exam of exams){
 if(!Object.keys(patch).some(k=>k.startsWith(exam+'/')))continue;
 const fresh=readBank(exam);
 for(const k of Object.keys(patch).filter(k=>k.startsWith(exam+'/'))){
  const value=k.split('/').slice(1).reduce((obj,key)=>obj?.[key],fresh);
  if(JSON.stringify(value??null)!==JSON.stringify(old[k]??null))throw Error('Concurrent change '+k+'; no patch applied.');
 }
}
firebase(['database:update','/question_banks',join(out,'patch.json'),'--force']);
console.log('Applied '+Object.keys(patch).length+' image-related field repairs. Test JSON and other database paths unchanged. Report: '+out);
