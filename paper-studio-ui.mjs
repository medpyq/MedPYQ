import {paperMeta,makePrompt,parseDraft,mergePage,figureBox,allocateIds,toNative,validFigureUrl} from './paper-studio-core.mjs';
const $=id=>document.getElementById(id);
export function mountPaperStudio({admin,auth,call,readBank,catalog,prepare,resetReview}){
 let pdf=null,imageFiles=[],page=1,pageCount=0,sourceToken=0,busy=false,stop=false,owner=null,sourceFingerprint='',draftFingerprint='';
 const status=(message,error=false)=>{$('studioStatus').textContent=message;$('studioStatus').className='status '+(error?'error':'');};
 const meta=()=>paperMeta($('exam').value,$('studioYear').value,$('studioSession').value,$('studioPart').value,$('studioCount').value,$('studioTime').value);
 const draft=()=>parseDraft(JSON.parse($('studioJson').value||'{"questions":[]}'));
 const save=rows=>{$('studioJson').value=JSON.stringify({questions:rows},null,2);resetReview();summarize();};
 const ensure=()=>{if(!admin()||auth.currentUser?.uid!==owner)throw Error('Administrator session changed. Sign in again.');};
 async function action(fn){if(busy||!admin())return;owner=auth.currentUser.uid;busy=true;stop=false;const locked=[...document.querySelectorAll('[data-studio-action],#exam,#studioYear,#studioSession,#studioPart,#studioCount,#studioTime,#studioJson,#studioLoad,#studioSource')].filter(b=>!b.disabled);for(const b of locked)b.disabled=true;try{await fn();}catch(e){status(e.message||'Operation failed.',true);}finally{busy=false;for(const b of locked)b.disabled=false;}}
 function options(){const exam=$('exam').value;const sessions=exam==='fmge'?['January','July']:exam==='inicet'?['May','November']:['Annual'];const parts=exam==='fmge'?['Part 1','Part 2']:exam==='upsc-cms'?['Paper I','Paper II']:exam==='neet-pg'?['Full Paper','Shift 1','Shift 2']:['Full Paper'];$('studioSession').replaceChildren(...sessions.map(v=>new Option(v,v)));$('studioPart').replaceChildren(...parts.map(v=>new Option(v,v)));$('studioCount').value=exam==='fmge'?150:exam==='upsc-cms'?120:200;$('studioTime').value=exam==='fmge'?150:exam==='upsc-cms'?120:exam==='inicet'?180:210;}
 options();$('studioYear').value=new Date().getFullYear();$('exam').addEventListener('change',options);
 for(const id of ['studioYear','studioSession','studioPart','studioCount','studioTime','studioJson'])$(id).addEventListener('input',resetReview);
 function summarize(){
 const el=$('studioDraftSummary');el.replaceChildren();
 try{
 const rows=draft(),m=meta(),nums=new Set(rows.map(q=>q.number)),missing=Array.from({length:m.count},(_,i)=>i+1).filter(n=>!nums.has(n)),warnings=[];
 let figures=0,uploaded=0;const stems=new Map();
 for(const q of rows){
  const issues=Array.isArray(q.flags)?q.flags.slice():['Review flags missing'];
  if(!q.stem?.trim())issues.push('Missing stem');
  if(!Array.isArray(q.options)||q.options.length<2||q.options.some(o=>typeof o!=='string'||!o.trim()))issues.push('Missing options');
  if(!/^[A-F]$/.test(q.ans_key||'')||q.ans_key.charCodeAt(0)-65>=(q.options?.length||0))issues.push('Missing or invalid answer');
  if(!q.explanation?.trim())issues.push('Missing explanation');
  if(!q.assignments||!Object.keys(q.assignments).length)issues.push('No subject or chapter');
  const key=String(q.stem||'').replace(/<[^>]*>/g,' ').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  if(key.length>25&&stems.has(key))issues.push('Possible repeated stem (Q'+stems.get(key)+')');else if(key)stems.set(key,q.number);
  for(const f of q.figures||[]){figures++;try{figureBox(f);if(validFigureUrl(m,q.number,f.url))uploaded++;else issues.push('Figure pending upload');}catch(e){issues.push(e.message);}}
  if(issues.length)warnings.push('Q'+q.number+': '+issues.join('; '));
 }
 const heading=document.createElement('strong');heading.textContent=rows.length+'/'+m.count+' questions · '+uploaded+'/'+figures+' figures uploaded · '+warnings.length+' questions to inspect';el.append(heading);
 const msg=document.createElement('p');msg.textContent=missing.length?'Missing source numbers: '+missing.join(', '):'Source numbering complete.';el.append(msg);
 if(warnings.length){const list=document.createElement('ul');for(const warn of warnings){const li=document.createElement('li');li.textContent=warn;list.append(li);}el.append(list);}
 }catch(e){el.textContent='Draft check: '+e.message;}
 }
 $('studioCheck').onclick=summarize;
 for(const id of ['studioYear','studioSession','studioPart','studioCount','studioTime'])$(id).addEventListener('change',summarize);
 $('studioJson').addEventListener('change',summarize);
 function requireRights(){ensure();if(!$('studioRights').checked)throw Error('Confirm permission to process and distribute the source and figures first.');}
 async function canvasFor(n,max=2200){
 if(n<1||n>pageCount)throw Error('Source page not available. Reopen the same PDF or image files.');
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
 if(pdf){const p=await pdf.getPage(n),unit=p.getViewport({scale:1}),v=p.getViewport({scale:Math.min(3,max/Math.max(unit.width,unit.height))});canvas.width=Math.ceil(v.width);canvas.height=Math.ceil(v.height);await p.render({canvasContext:ctx,viewport:v}).promise;}
 else{const bitmap=await createImageBitmap(imageFiles[n-1]);const scale=Math.min(1,max/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();}
 ensure();return canvas;
 }
 async function showPage(n){const c=await canvasFor(n);page=n;$('studioPageNo').textContent=n+' / '+pageCount;$('studioPageCanvas').replaceChildren(c);}
 $('studioSource').onchange=()=>action(async()=>{
 const files=[...$('studioSource').files];if(!files.length)return;if(files.some(f=>f.size>50*1024*1024)||files.length>100)throw Error('Limit: 50 MB per source file, 100 images.');
 const token=++sourceToken;pdf=null;sourceFingerprint='';const digests=[];for(const file of files){const bytes=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());digests.push(Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join(''));}ensure();sourceFingerprint=digests.join(':');imageFiles=[];pageCount=0;$('studioPageCanvas').replaceChildren();if(draftFingerprint&&draftFingerprint!==sourceFingerprint)throw Error('The selected source does not match the saved draft. Reopen the original source.');imageFiles=[];pageCount=0;$('studioPageCanvas').replaceChildren();
 if(files.length===1&&files[0].name.toLowerCase().endsWith('.pdf')){
 status('Opening PDF locally…');const base='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
 const lib=await import(base+'pdf.mjs');ensure();lib.GlobalWorkerOptions.workerSrc=base+'pdf.worker.mjs';
 pdf=await lib.getDocument({data:new Uint8Array(await files[0].arrayBuffer()),isEvalSupported:false,enableXfa:false}).promise;pageCount=pdf.numPages;
 }else{if(files.some(f=>!/^image\/(jpeg|png|webp)$/.test(f.type)))throw Error('Select one PDF or JPEG/PNG/WebP page images.');imageFiles=files;pageCount=files.length;}
 if(token!==sourceToken)return;ensure();await showPage(1);status(pageCount+' source pages ready. Nothing uploaded yet.');
 });
 $('studioPrevious').onclick=()=>action(()=>showPage(Math.max(1,page-1)));
 $('studioNext').onclick=()=>action(()=>showPage(Math.min(pageCount,page+1)));
 $('studioStop').onclick=()=>{stop=true;status('Stopping after current operation…');};
 $('studioCopy').onclick=()=>action(async()=>{await navigator.clipboard.writeText(makePrompt(meta(),await catalog()));status('Prompt copied. Attach your authorized source in ChatGPT or Gemini; paste the strict JSON below.');});
 async function scan(n,rows){requireRights();const c=await canvasFor(n,2000),jpeg=c.toDataURL('image/jpeg',.88).split(',')[1];
 const prompt=makePrompt(meta(),await catalog(),'source page '+n+' only')+' IMPORTANT: all figure page values must be '+n+'.';
 const result=await call('scanStudioPage',{prompt,image:jpeg,rights:true});ensure();draftFingerprint=sourceFingerprint;
 return mergePage(rows,parseDraft(result));
 }
 $('studioScan').onclick=()=>action(async()=>{status('Scanning page '+page+'…');const rows=await scan(page,draft());save(rows);status(rows.length+' questions in draft. Review flags, numbering and figure boxes.');});
 $('studioScanAll').onclick=()=>action(async()=>{requireRights();if(!pageCount)throw Error('Choose a source PDF first.');let rows=draft();const start=page;
 for(let n=start;n<=pageCount&&!stop;n++){status('Scanning page '+n+' of '+pageCount+' — '+rows.length+' questions saved in draft.');page=n;$('studioPageNo').textContent=n+' / '+pageCount;rows=await scan(n,rows);save(rows);$('studioPageNo').textContent=n+' / '+pageCount;}
 await showPage(page);status(rows.length+' questions extracted. Review draft before upload.');});
 function download(name,value){const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 $('studioSave').onclick=()=>action(async()=>download(meta().id+'-draft.json',{meta:meta(),sourceFingerprint:draftFingerprint||sourceFingerprint,questions:draft()}));
 $('studioLoad').onchange=()=>action(async()=>{const f=$('studioLoad').files[0];if(!f)return;if(f.size>8*1024*1024)throw Error('Draft too large.');const data=JSON.parse(await f.text());ensure();if(data.meta){$('exam').value=data.meta.exam;$('exam').dispatchEvent(new Event('change'));for(const [id,key] of Object.entries({studioYear:'year',studioSession:'session',studioPart:'part',studioCount:'count',studioTime:'time'}))$(id).value=data.meta[key];meta();}draftFingerprint=typeof data.sourceFingerprint==='string'?data.sourceFingerprint:'';if(sourceFingerprint&&draftFingerprint&&sourceFingerprint!==draftFingerprint){pdf=null;imageFiles=[];pageCount=0;sourceFingerprint='';$('studioPageCanvas').replaceChildren();$('studioPageNo').textContent='Reopen original source';}save(parseDraft(data));status('Draft restored. Reopen the matching source if figures remain.');});
 function crop(c,f){const [l,t,r,b]=figureBox(f).box;const out=document.createElement('canvas');out.width=Math.max(1,Math.round((r-l)*c.width));out.height=Math.max(1,Math.round((b-t)*c.height));out.getContext('2d',{alpha:false}).drawImage(c,l*c.width,t*c.height,(r-l)*c.width,(b-t)*c.height,0,0,out.width,out.height);return out;}
 async function loaded(url){return new Promise((resolve,reject)=>{const im=new Image(),timeout=setTimeout(()=>reject(Error('CDN image not available yet. Retry verification.')),15000);im.onload=()=>{clearTimeout(timeout);resolve(im);};im.onerror=()=>{clearTimeout(timeout);reject(Error('CDN image not available yet. Retry verification.'));};im.src=url;});}
 $('studioFigures').onclick=()=>action(async()=>{const rows=draft(),holder=$('studioFigureList');holder.replaceChildren();let last=-1,c;
 for(const q of rows)for(const f of q.figures||[]){ensure();figureBox(f);const panel=document.createElement('div');panel.className='tag-box';const title=document.createElement('p');title.textContent='Q'+q.number+' · page '+f.page+' · '+f.target+' · '+f.box.join(', ');panel.append(title);if(f.url){const link=document.createElement('span');link.textContent='Uploaded — verify with Prepare';panel.append(link);}else{if(last!==f.page){c=await canvasFor(f.page);last=f.page;}panel.append(crop(c,f));const fields=document.createElement('div');fields.className='grid';
 const coords=f.box.map((v,i)=>{const label=document.createElement('label');label.textContent=['Left','Top','Right','Bottom'][i];const input=document.createElement('input');input.type='number';input.min='0';input.max='1';input.step='.001';input.value=v;label.append(input);fields.append(label);return input;});
 const apply=document.createElement('button');apply.type='button';apply.className='secondary';apply.textContent='Apply crop';apply.onclick=()=>{try{if(!admin()||busy)throw Error('Finish the current action first.');const latest=draft(),target=latest.find(x=>x.number===q.number),position=q.figures.indexOf(f);if(!target?.figures?.[position]||JSON.stringify(target.figures[position])!==JSON.stringify(f))throw Error('Draft changed. Preview crops again.');const box=coords.map(i=>Number(i.value));figureBox({...f,box});target.figures[position]={...f,box};delete target.figures[position].url;save(latest);$('studioFigures').click();}catch(e){status(e.message,true);}};
 panel.append(fields,apply);}holder.append(panel);}status('Inspect crops and edit normalized boxes in the draft JSON as needed.');});
 $('studioUpload').onclick=()=>action(async()=>{requireRights();const rows=draft(),m=meta();let last=-1,c,total=0;
 for(const q of rows)for(const f of q.figures||[]){if(stop){status('Stopped. Uploaded figure URLs retained.');return;}requireRights();figureBox(f);if(f.url){if(!validFigureUrl(m,q.number,f.url))throw Error('Figure URL belongs to a different paper or question. Remove it and upload again.');await loaded(f.url);continue;}if(last!==f.page){c=await canvasFor(f.page);last=f.page;}const out=crop(c,f),data=out.toDataURL('image/webp',.96);if(!data.startsWith('data:image/webp;base64,'))throw Error('WebP encoding not supported on this browser.');status('Uploading figure for question '+q.number+'…');const result=await call('uploadStudioFigure',{paperId:m.id,number:q.number,content:data.split(',')[1],rights:true});ensure();if(!validFigureUrl(m,q.number,result.url))throw Error('Unexpected image URL.');f.url=result.url;draftFingerprint=sourceFingerprint;save(rows);await loaded(f.url);total++;}
 status(total+' new figures uploaded and verified. Save draft, then prepare review.');});
 $('studioPrepare').onclick=()=>action(async()=>{const m=meta(),chapters=await catalog();let rows=draft();const bank=await readBank(m.exam);ensure();rows=allocateIds(m,rows,bank);for(const q of rows)for(const f of q.figures||[]){figureBox(f);if(!validFigureUrl(m,q.number,f.url))throw Error('Upload all figures for the current paper before preparing.');await loaded(f.url);}const payload=toNative(m,rows,chapters);save(rows);await prepare(payload,m,rows,bank);status('Prepared '+rows.length+' questions. Review below before publication. '+(m.legacy?'Existing paper: QBank import only.':'New paper: Pro test catalog publication after QBank import.'));});
 return {clear(){sourceToken++;pdf=null;imageFiles=[];pageCount=0;stop=true;owner=null;sourceFingerprint='';draftFingerprint='';$('studioJson').value='';$('studioRights').checked=false;$('studioSource').value='';$('studioLoad').value='';$('studioPageCanvas').replaceChildren();$('studioFigureList').replaceChildren();$('studioDraftSummary').replaceChildren();$('studioPageNo').textContent='No source';}};
}
