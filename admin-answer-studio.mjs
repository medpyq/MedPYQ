// Shared mobile-first admin editor. Store sanitized semantic HTML rather than clipboard styling.
const allowed=new Set('P BR DIV SPAN STRONG B I EM U S DEL SUB SUP UL OL LI TABLE THEAD TBODY TFOOT TR TH TD CAPTION COLGROUP COL H1 H2 H3 H4 H5 H6 BLOCKQUOTE PRE CODE IMG FIGURE FIGCAPTION HR A'.split(' '));
const denied=new Set('SCRIPT STYLE IFRAME OBJECT EMBED SVG MATH FORM INPUT BUTTON LINK META TEXTAREA TEMPLATE NOSCRIPT'.split(' '));
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function url(v,base){try{const u=new URL(v,base);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}}
export function sanitizeAnswer(raw,base=location.href){
 const doc=new DOMParser().parseFromString(String(raw||''),'text/html'),out=document.createElement('div');
 function copy(n,p){
  if(n.nodeType===3){p.append(document.createTextNode(n.textContent));return;}
  if(n.nodeType!==1||denied.has(n.tagName))return;
  let e=p;
  if(allowed.has(n.tagName)){
   e=document.createElement(n.tagName.toLowerCase());
   if(n.tagName==='IMG'){const src=url(n.getAttribute('src')||'',base);if(!n.getAttribute('src')||!src)return;e.src=src;e.alt=n.getAttribute('alt')||'Illustration';}
   if(n.tagName==='A'){const href=url(n.getAttribute('href')||'',base);if(href&&n.getAttribute('href')){e.href=href;e.rel='noopener noreferrer';e.target='_blank';}}
   for(const k of ['rowspan','colspan','start','value','span']){if(!n.hasAttribute(k))continue;const v=Number(n.getAttribute(k));if(Number.isInteger(v)&&v>=1&&v<=1000)e.setAttribute(k,String(v));}
   p.append(e);
  }
  // Clipboard HTML sometimes uses CSS spans instead of semantic emphasis.
  if(!['IMG','BR','HR','TABLE','TR','UL','OL'].includes(n.tagName)){
   for(const [test,tag] of [[/bold|[6-9]00/.test(n.style?.fontWeight||''),'strong'],[/italic|oblique/.test(n.style?.fontStyle||''),'em'],[/underline/.test(n.style?.textDecoration||''),'u']]){
    if(test){const b=document.createElement(tag);e.append(b);e=b;}
   }
  }
  for(const c of n.childNodes)copy(c,e);
 }
 for(const n of doc.body.childNodes)copy(n,out);
 return out.innerHTML;
}
// Handle mobile clipboard fallbacks: Unicode list markers and rectangular TSV tables.
export function normalizePlainClipboard(text){
 const lines=String(text).replace(/\r\n?/g,'\n').split('\n'),out=[];
 const row=s=>s.split('\t').map(x=>x.trim().replace(/\|/g,'\\|'));
 const tableRow=cols=>'| '+cols.join(' | ')+' |';
 let fenced=false;
 for(let i=0;i<lines.length;i++){
  if(/^\s*(?:```|~~~)/.test(lines[i])){fenced=!fenced;out.push(lines[i]);continue;}
  if(fenced){out.push(lines[i]);continue;}
  if(lines[i].includes('\t')&&!/^\s*[-*+•●▪◦‣]/.test(lines[i])){
   const cols=row(lines[i]);let j=i+1;
   while(j<lines.length&&lines[j].includes('\t')&&row(lines[j]).length===cols.length)j++;
   if(cols.length>=2&&j-i>=2&&cols.every(Boolean)){out.push('',tableRow(cols),tableRow(cols.map(()=> '---')),...lines.slice(i+1,j).map(x=>tableRow(row(x))),'');i=j-1;continue;}
  }
  out.push(lines[i].replace(/^(\s*)([•●▪◦‣])\s+/,(_,space)=>space+'- '));
 }
 return out.join('\n');
}
function fromText(text){
 if(/^\s*<(?:div|p|table|ul|ol|h[1-6]|section|figure|b|strong|img)\b/i.test(text))return text;
 text=normalizePlainClipboard(text);
 if(window.marked?.parse)return window.marked.parse(text,{gfm:true,breaks:true});
 if(/(?:^|\n)\s*(?:[-*+] |\d+\. |\| |#{1,6} )|\*\*/.test(text))throw Error('Markdown formatter is still loading. Retry paste in a moment.');
 return '<p>'+esc(text).replace(/\n/g,'<br>')+'</p>';
}
export function clipboardAnswer(html,text){
 // Rich clipboard HTML preserves actual nested lists and table cells; plain-text
 // Markdown is preferred only when the clipboard contains no rich structure.
 if(html&&/<(?:table|ul|ol|li|h[1-6]|strong|b|em|img|blockquote|pre)\b/i.test(html))return html;
 if(text&&(/(?:^|\n)\s*(?:[-*+•●▪◦‣] |\d+\. |\| |#{1,6} )|\*\*/.test(text)||text.includes('\t')))return fromText(text);
 return html||fromText(text);
}
async function toWebp(file){
 if(!file||!/^image\/(?:jpeg|png|webp|gif|bmp|avif|heic|heif)$/.test(file.type)||file.size>25e6)throw Error('Choose a supported image under 25 MB.');
 const object=URL.createObjectURL(file);try{
  const image=new Image();image.src=object;await image.decode();
  const ratio=Math.min(1,2000/Math.max(image.naturalWidth,image.naturalHeight));const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
  for(const quality of [.92,.85,.73,.6]){const data=canvas.toDataURL('image/webp',quality);if(data.startsWith('data:image/webp;base64,')&&data.length<2666600)return data.split(',')[1];}
  throw Error('Image is too large after compression.');
 }finally{URL.revokeObjectURL(object);}
}
const ENDPOINT='https://us-central1-medpyq-elearning.cloudfunctions.net/uploadAnswerAsset';
async function upload(file,context,token,replaceUrl){
 const content=await toWebp(file);const res=await fetch(ENDPOINT,{method:'POST',headers:{Authorization:'Bearer '+await token(),'Content-Type':'application/json'},body:JSON.stringify({...context,content,...(replaceUrl?{replaceUrl}:{})})});
 let data;try{data=await res.json();}catch{throw Error('Image service unavailable.');}
 if(!res.ok||!data.url)throw Error(data.error||'Image upload failed.');return data;
}
const css=`
.answer-studio{border:1px solid #cbd5e1;border-radius:12px;background:#fff;color:#172b45;overflow:hidden;margin:8px 0 12px}
.answer-studio .as-tools{display:flex;flex-wrap:wrap;gap:5px;padding:8px;background:#edf3f9;border-bottom:1px solid #cbd5e1}
.answer-studio button{padding:8px 10px;border:1px solid #aabdd0;border-radius:7px;background:white;color:#15375b;font:600 12px system-ui;min-height:34px;cursor:pointer}
.answer-studio button:disabled{opacity:.5;cursor:default}.answer-studio .as-body{padding:14px;min-height:180px;max-height:65vh;overflow:auto;outline:none;font:15px/1.65 system-ui;overflow-wrap:anywhere}
.answer-studio .as-status{padding:6px 10px;font:12px system-ui;color:#526477;min-height:25px}.answer-studio .as-body:focus{box-shadow:inset 0 0 0 2px #1767aa}
.answer-studio .as-body img{max-width:100%;height:auto;cursor:pointer}.answer-studio .as-body img.as-selected{outline:3px solid #156bc0}
.answer-studio .as-body ul{list-style:disc outside;padding-left:1.7em}.answer-studio .as-body ol{list-style:decimal outside;padding-left:1.7em}.answer-studio .as-body ul ul{list-style:circle}.answer-studio .as-body li{display:list-item;margin:3px 0}
.answer-studio .as-body table{border-collapse:collapse;display:block;overflow-x:auto;max-width:100%;margin:10px 0}.answer-studio .as-body th,.answer-studio .as-body td{border:1px solid #bcc9d7;padding:8px;min-width:65px;text-align:left}.answer-studio .as-body th{background:#e6eef7;font-weight:700}
.answer-studio .as-body h1,.answer-studio .as-body h2,.answer-studio .as-body h3{font-weight:750;line-height:1.35;margin:12px 0 6px}.answer-studio .as-body p{margin:7px 0}.answer-studio .as-body blockquote{border-left:3px solid #88a9cb;padding-left:10px}
`;
export function mountAnswerStudio({textarea,saveButton,context,token,base=location.href}){
 if(!textarea)return;if(textarea.answerStudio)return textarea.answerStudio;
 if(!document.getElementById('answer-studio-css')){const style=document.createElement('style');style.id='answer-studio-css';style.textContent=css;document.head.append(style);}
 const shell=document.createElement('section');shell.className='answer-studio';shell.innerHTML='<div class="as-tools"></div><div class="as-body" contenteditable="true" role="textbox" aria-label="Explanation editor" aria-multiline="true"></div><div class="as-status" role="status"></div>';
 const body=shell.querySelector('.as-body'),tools=shell.querySelector('.as-tools'),status=shell.querySelector('.as-status');
 let pending=false,selected=null,range=null,preview=false,replace=false,dirty=false;
 const canonical=new WeakMap();
 const say=s=>status.textContent=s;
 const sync=()=>{const clone=body.cloneNode(true);const original=body.querySelectorAll('img');clone.querySelectorAll('img').forEach((img,i)=>{if(canonical.has(original[i]))img.src=canonical.get(original[i]);});textarea.value='<div>'+sanitizeAnswer(clone.innerHTML,base)+'</div>';dirty=true;saveDraft();};
 const remember=()=>{const sel=getSelection();if(sel?.rangeCount&&body.contains(sel.anchorNode))range=sel.getRangeAt(0).cloneRange();};
 const insert=html=>{body.focus();const sel=getSelection();if(range&&body.contains(range.commonAncestorContainer)){sel.removeAllRanges();sel.addRange(range);}else{const r=document.createRange();r.selectNodeContents(body);r.collapse(false);sel.removeAllRanges();sel.addRange(r);}if(!document.execCommand('insertHTML',false,html)){const r=sel.getRangeAt(0);const fragment=r.createContextualFragment(html),last=fragment.lastChild;r.deleteContents();r.insertNode(fragment);if(last){r.setStartAfter(last);r.collapse(true);sel.removeAllRanges();sel.addRange(r);}}remember();sync();};
 const button=(name,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=name;b.addEventListener('mousedown',e=>e.preventDefault());b.onclick=fn;tools.append(b);return b;};
 const initial=textarea.value;
 const draftKey='answer-studio:'+JSON.stringify([context.platform,context.exam||context.college,context.subject,context.id]);
 let buffered=null;try{buffered=JSON.parse(sessionStorage.getItem(draftKey)||'null');}catch{}
 const saveDraft=()=>{try{sessionStorage.setItem(draftKey,JSON.stringify({original:initial,html:textarea.value}));}catch{}};
 textarea.addEventListener('change',saveDraft);
 try{body.innerHTML=sanitizeAnswer(fromText(initial),base);}catch{body.textContent=initial;say('Markdown formatter loading; original answer is unchanged.');}
 textarea.hidden=true;textarea.style.display='none';textarea.after(shell);
 for(const [label,cmd,arg] of [['Bold','bold'],['Italic','italic'],['Underline','underline'],['Bullets','insertUnorderedList'],['Numbered','insertOrderedList'],['Heading','formatBlock','h3'],['Undo','undo'],['Redo','redo']])button(label,()=>{if(preview||pending)return;body.focus();document.execCommand(cmd,false,arg);sync();});
 button('Table',()=>{if(!preview&&!pending)insert('<table><thead><tr><th>Heading 1</th><th>Heading 2</th></tr></thead><tbody><tr><td>Value</td><td>Value</td></tr></tbody></table><p><br></p>');});
 if(buffered?.original===initial&&typeof buffered.html==='string'&&buffered.html!==initial)button('Restore draft',()=>{if(!pending&&!preview){body.innerHTML=sanitizeAnswer(buffered.html,base);sync();say('Draft restored. Save Live to publish.');}});
 const picker=document.createElement('input');picker.type='file';picker.accept='image/*';picker.multiple=true;picker.hidden=true;shell.append(picker);
 const add=button('Upload image',()=>{if(!preview&&!pending){remember();replace=false;picker.multiple=true;picker.click();}});
 const rep=button('Replace image',()=>{if(!preview&&!pending&&selected){replace=true;picker.multiple=false;picker.click();}});rep.disabled=true;
 const del=button('Remove image',()=>{if(!preview&&!pending&&selected){selected.remove();selected=null;rep.disabled=del.disabled=true;sync();}});del.disabled=true;
 const show=button('Preview',()=>{if(pending)return;preview=!preview;body.contentEditable=String(!preview);show.textContent=preview?'Edit':'Preview';say(preview?'Student preview':'Editing explanation');});
 const raw=button('Paste Markdown / HTML',()=>{if(preview||pending)return;const panel=document.createElement('textarea');panel.placeholder='Paste the complete Markdown or HTML answer';panel.rows=8;panel.style.cssText='width:100%;padding:12px;border:1px solid #aac';shell.insertBefore(panel,body);panel.focus();raw.disabled=true;const apply=button('Insert formatted text',()=>{try{insert(sanitizeAnswer(fromText(panel.value),base));panel.remove();apply.remove();cancel.remove();raw.disabled=false;}catch(e){say(e.message);}});const cancel=button('Cancel paste',()=>{panel.remove();apply.remove();cancel.remove();raw.disabled=false;});});
 async function files(list,replaceTarget){
  if(pending||preview||!list.length)return;pending=true;if(saveButton)saveButton.disabled=true;add.disabled=rep.disabled=del.disabled=true;
  try{for(const file of list){say('Compressing and uploading image…');const old=replaceTarget&&(canonical.get(replaceTarget)||replaceTarget.src);const result=await upload(file,context,token,old);
    if(!shell.isConnected)throw Error('Question changed. Image was uploaded, but not inserted.');
    if(replaceTarget){canonical.set(replaceTarget,result.url);replaceTarget.src=result.previewUrl||result.url;sync();}
    else{const img=document.createElement('img');img.src=result.url;img.alt=file.name.replace(/\.[^.]+$/,'')||'Illustration';insert(img.outerHTML+'<p><br></p>');}
    say(result.purgeRequested?'Image saved. CDN refresh requested.':'Image saved. CDN refresh may take time.');
   }}catch(e){say(e.message);}finally{pending=false;add.disabled=false;rep.disabled=del.disabled=!selected;if(saveButton)saveButton.disabled=false;}
 }
 picker.onchange=()=>{const list=[...picker.files],target=replace?selected:null;picker.value='';files(list,target);};
 body.addEventListener('click',e=>{selected?.classList.remove('as-selected');selected=e.target.tagName==='IMG'?e.target:null;if(selected)selected.classList.add('as-selected');rep.disabled=del.disabled=!selected;remember();});
 body.addEventListener('keyup',remember);body.addEventListener('mouseup',remember);body.addEventListener('input',()=>{remember();sync();});
 body.addEventListener('paste',e=>{if(preview||pending){e.preventDefault();return;}const cb=e.clipboardData;if(!cb)return;e.preventDefault();const list=[...cb.files].filter(x=>x.type.startsWith('image/'));try{const html=cb.getData('text/html'),plain=cb.getData('text/plain');if(html||plain)insert(sanitizeAnswer(clipboardAnswer(html,plain),base));if(list.length)files(list,null);}catch(err){say(err.message);}});
 const instance={prepare(){if(pending){say('Wait for image upload to finish.');return false;}if(dirty)sync();return true;},markSaved(){try{sessionStorage.removeItem(draftKey);}catch{}},get dirty(){return dirty;}};
 textarea.answerStudio=instance;say('Paste formatted answers, or upload an image. Save Live publishes the explanation.');return instance;
}
