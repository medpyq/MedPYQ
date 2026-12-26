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
const clean=s=>String(s??'').trim().replace(/&amp;/gi,'&');
const blank=s=>!clean(s)||/^(?:null|undefined|none|#|about:blank|n\/a)$/i.test(clean(s));
const hostAllowed=u=>u.protocol==='https:'&&!u.username&&!u.password&&(
  /^(?:blogger\.googleusercontent\.com|[a-z0-9-]+\.bp\.blogspot\.com|(?:lh[0-9]+|[a-z0-9-]+)\.googleusercontent\.com|medpyq\.github\.io|cdn\.jsdelivr\.net|raw\.githubusercontent\.com|firebasestorage\.googleapis\.com)$/i.test(u.hostname));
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
    const r=await fetch(u,{redirect:'manual',headers:attempt===0&&!retry?{Range:'bytes=0-127'}:{'Accept':'image/*','Connection':'close'},signal:AbortSignal.timeout(15000)});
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
const repairable=s=>s==='missing'||s==='malformed'||s.startsWith('broken-');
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
function issue(loc,field,reason,extra={}){issues.push({...loc,field,reason,...extra});}
function change(loc,field,before,after,reason,paper){
 if(before===after)return;
 const k=loc.exam+'/'+loc.subject+'/'+loc.key+'/'+field;
 if(Object.hasOwn(patch,k)&&patch[k]!==after)throw Error('Conflicting patch '+k);
 patch[k]=after;old[k]=before===undefined?null:before;changed.push({...loc,field,reason,paper});
}
async function choose(cands){
 const urls=[...new Set(cands.filter(v=>typeof v.src==='string').map(v=>clean(v.src)).filter(x=>!blank(x)))];
 if(urls.length!==1)return {reason:urls.length?'conflicting test images':'no matching test image'};
 const src=urls[0],state=await probe(src);
 return state==='ok'?{src,paper:cands.find(v=>clean(v.src)===src)?.paper}:{reason:'test image '+state};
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
 const m=matched(exam,q),fields=retry?retryFields.get([exam,subject,key].join('/')):null;
 const needs=field=>!retry||fields?.has(field);
 if(needs('img')){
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
   const selected=await choose(m.map(v=>({src:v.q.img,paper:v.paper})));
   if(selected.src && !(blank(q.img)&&tags(q.stem).some(t=>!blank(t.src))))change(loc,'img',q.img,selected.src,'verified same-ID and same-stem test image',selected.paper);
   else if(!blank(q.img)||imageHint(q.stem)||m.some(v=>!blank(v.q.img)))issue(loc,'img',selected.reason||'inline stem figure already present',{currentStatus:s,src:q.img??''});
  }
 }
 }
 }
 for(const field of ['stem','explanation'])if(needs(field))await inspectHtml(loc,field,q[field],m.map(v=>({content:v.q[field],paper:v.paper})));
 if(needs('options')&&(Array.isArray(q.options)||q.options&&typeof q.options==='object')){
  for(const [i,option] of Object.entries(q.options)){if(!safeKey(i))continue;await inspectHtml(loc,'options/'+i,option,m.flatMap(v=>Object.values(v.q.options||{}).filter(o=>norm(o)===norm(option)).map(o=>({content:o,paper:v.paper}))));}
 }
}
async function runPool(tasks,limit=8){let i=0;await Promise.all(Array.from({length:limit},async()=>{while(i<tasks.length){const f=tasks[i++];await f();}}));}
for(const exam of exams){
 console.log('Reading live subject bank: '+exam);
 const bank=readBank(exam),tasks=[];
 for(const [subject,records] of Object.entries(bank)){
  if(!safeKey(subject)||!records||typeof records!=='object')continue;
  for(const [key,q] of Object.entries(records)){
   if(!safeKey(key)||!q||typeof q!=='object'||!id(q)||typeof q.stem!=='string')continue;
   if(!retry||retryFields.has([exam,subject,key].join('/')))tasks.push(()=>inspect(exam,subject,key,q));
  }
 }
 if(!tasks.length){if(retry){counts[exam]=0;continue;}throw Error('No records recognized in '+exam+'; aborting without writes.');}
 counts[exam]=tasks.length;console.log('Auditing '+tasks.length+' records in '+exam);await runPool(tasks,retry?4:8);
}
const write=(name,data)=>writeFileSync(join(out,name),JSON.stringify(data,null,2),{mode:0o600});
write('report.json',{counts,referencePapers:papers,changed,issues});write('patch.json',patch);write('original-image-fields.json',old);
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
