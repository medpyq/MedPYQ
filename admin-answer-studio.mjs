// Shared mobile-first admin editor. Store sanitized semantic HTML rather than clipboard styling.
const allowed=new Set('P BR DIV SPAN STRONG B I EM U S DEL SUB SUP UL OL LI TABLE THEAD TBODY TFOOT TR TH TD CAPTION COLGROUP COL H1 H2 H3 H4 H5 H6 BLOCKQUOTE PRE CODE IMG FIGURE FIGCAPTION HR A MARK FONT'.split(' '));
const denied=new Set('SCRIPT STYLE OBJECT EMBED SVG MATH FORM INPUT BUTTON LINK META TEXTAREA TEMPLATE NOSCRIPT'.split(' '));
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function url(v,base){if(!v)return '';try{const u=new URL(v,base);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}}
// Only inert presentation properties survive; never copy arbitrary CSS or attributes.
const hlColors={yellow:'#fef08a',green:'#bbf7d0',pink:'#fbcfe8',blue:'#bae6fd',orange:'#fed7aa'};
function safeColor(value){return /^(?:#[0-9a-f]{3,8}|rgba?\([0-9.,% ]+\)|[a-z]{3,20})$/i.test(value||'')&&!/^(?:inherit|initial|unset|revert)$/i.test(value)?value:'';}
export function copySafeFormatting(n,e){
 const tag=n.tagName;
 const color=safeColor(n.style?.color||n.getAttribute('color'));
 const bg=safeColor(n.style?.backgroundColor);
 if(color)e.style.color=color;
 if(bg)e.style.backgroundColor=bg;
 const size=n.style?.fontSize||'';
 if(/^(?:[1-3][0-9]|40)px$/.test(size))e.style.fontSize=size;
 if(['left','center','right','justify'].includes(n.style?.textAlign))e.style.textAlign=n.style.textAlign;
 if(tag==='MARK'&&hlColors[n.dataset?.mppHl]){e.dataset.mppHl=n.dataset.mppHl;e.style.backgroundColor=hlColors[n.dataset.mppHl];}
 if(n.classList?.contains('mpp-callout-box')&&tag==='DIV')e.className='mpp-callout-box';
 if(tag==='SPAN'&&n.getAttribute('data-as-caption')==='1')e.setAttribute('data-as-caption','1');
 if(tag==='IMG'){
  const w=n.style?.width||n.getAttribute('width')||'';
  if(/^(?:[1-9]\d?|100)%$/.test(w))e.style.width=w;
  else if(/^\d{1,4}(?:px)?$/.test(w)&&parseInt(w)>0&&parseInt(w)<=2000)e.style.width=parseInt(w)+'px';
  e.style.maxWidth='100%';e.style.height='auto';
  if(n.style?.display==='block')e.style.display='block';
  if(n.style?.marginLeft==='auto')e.style.marginLeft='auto';
  if(n.style?.marginRight==='auto')e.style.marginRight='auto';
 }
}
export function sanitizeAnswer(raw,base=location.href){
 const doc=new DOMParser().parseFromString(String(raw||''),'text/html'),out=document.createElement('div');
 function copy(n,p){
  if(n.nodeType===3){p.append(document.createTextNode(n.textContent));return;}
  if(n.nodeType!==1||denied.has(n.tagName))return;
  if(['AUDIO','VIDEO','IFRAME'].includes(n.tagName)){
   const src=url(n.getAttribute('src')||n.querySelector('source')?.getAttribute('src')||'',base);
   if(src){const a=document.createElement('a');a.href=src;a.rel='noopener noreferrer';a.target='_blank';a.textContent=n.getAttribute('title')||({AUDIO:'Listen audio',VIDEO:'Watch video',IFRAME:'Open media'})[n.tagName];p.append(a);}
   return;
  }
  let e=p;
  if(allowed.has(n.tagName)){
   e=document.createElement(n.tagName==='FONT'?'span':n.tagName.toLowerCase());
   copySafeFormatting(n,e);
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
 if(/^\s*<(?:div|p|table|ul|ol|h[1-6]|section|figure|b|strong|img|mark|span|a|audio|video|blockquote)\b/i.test(text))return text;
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
 const content=await toWebp(file);
 const send=async(force)=>fetch(ENDPOINT,{method:'POST',headers:{Authorization:'Bearer '+await token(force),'Content-Type':'application/json'},body:JSON.stringify({...context,content,...(replaceUrl?{replaceUrl}:{})})});
 let res=await send(false);if(res.status===401)res=await send(true);
 let data;try{data=await res.json();}catch{throw Error('Image service unavailable.');}
 if(!res.ok||!data.url)throw Error(data.error||'Image upload failed.');return data;
}
const css=`
.answer-studio{border:1px solid #cbd5e1;border-radius:12px;background:#fff;color:#172b45;overflow:hidden;margin:8px 0 12px;position:relative}
.answer-studio .as-tools,.answer-studio .as-mode{display:flex;flex-wrap:wrap;gap:5px;padding:8px;background:#edf3f9;border-bottom:1px solid #cbd5e1;align-items:center}
.answer-studio button,.answer-studio select,.as-dialog button,.as-dialog select{padding:8px 10px;border:1px solid #aabdd0;border-radius:7px;background:white;color:#15375b;font:600 12px system-ui;min-height:36px;cursor:pointer}
.answer-studio button[aria-pressed=true]{background:#14385e;color:white}
.answer-studio button:disabled,.as-dialog button:disabled{opacity:.5;cursor:default}
.answer-studio .as-body{padding:14px;min-height:180px;max-height:65vh;overflow:auto;outline:none;font:15px/1.65 system-ui;overflow-wrap:anywhere}
.answer-studio textarea.as-source{width:100%!important;box-sizing:border-box;min-height:200px;max-height:65vh;margin:0;border:0;border-radius:0;padding:14px;font:14px/1.6 monospace;background:white;color:#172b45;resize:vertical}
.answer-studio .as-status{padding:6px 10px;font:12px system-ui;color:#526477;min-height:25px}
.answer-studio .as-body:focus{box-shadow:inset 0 0 0 2px #1767aa}
.answer-studio .as-body img{max-width:100%;height:auto;cursor:pointer}.answer-studio .as-body img.as-selected{outline:3px solid #156bc0}
.answer-studio .as-body figure{margin:10px 0}.answer-studio .as-body figcaption{font-size:.85em;color:#526477}
.answer-studio .as-body ul{list-style:disc outside;padding-left:1.7em}.answer-studio .as-body ol{list-style:decimal outside;padding-left:1.7em}.answer-studio .as-body ul ul{list-style:circle}.answer-studio .as-body li{display:list-item;margin:3px 0}
.answer-studio .as-body table{border-collapse:collapse;display:block;overflow-x:auto;max-width:100%;margin:10px 0}.answer-studio .as-body th,.answer-studio .as-body td{border:1px solid #bcc9d7;padding:8px;min-width:65px;text-align:left}.answer-studio .as-body th{background:#e6eef7;font-weight:700}
.answer-studio .as-body h1,.answer-studio .as-body h2,.answer-studio .as-body h3{font-weight:750;line-height:1.35;margin:12px 0 6px}.answer-studio .as-body p{margin:7px 0}.answer-studio .as-body blockquote,.mpp-callout-box{border-left:3px solid #88a9cb;padding-left:10px}
.answer-studio.as-full{position:fixed!important;inset:0;z-index:2100000000;margin:0;border-radius:0;display:flex;flex-direction:column;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}
.answer-studio.as-full .as-body,.answer-studio.as-full textarea.as-source{flex:1;max-height:none;min-height:0;overflow:auto}
.answer-studio.as-placed{margin:0}.answer-studio .as-mode .as-save{margin-left:auto;background:#14385e;color:white}
.answer-studio [hidden],.as-dialog [hidden]{display:none!important}
.answer-studio.as-full ~ .mpp-modal-bg{z-index:2100000002!important}
.as-dialog{position:fixed;inset:0;z-index:2100000001;background:#102c5080;display:flex;align-items:center;justify-content:center;padding:12px;color:#172b45}
.as-dialog-panel{width:min(100%,680px);max-height:88dvh;overflow:auto;background:white;border-radius:14px;padding:16px;box-shadow:0 10px 35px #102c5066;font:14px system-ui}
.as-dialog-panel h3{margin:0 0 12px;font-size:17px}.as-dialog-panel input:not([type=checkbox]),.as-dialog-panel textarea,.as-dialog-panel select{width:100%;box-sizing:border-box;border:1px solid #aabdd0;border-radius:7px;background:white;color:#172b45;padding:10px;margin:5px 0 10px}
.as-dialog-panel label{display:block;font-weight:600;margin-top:7px}.as-dialog-panel .as-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0}
.as-results{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px;margin:12px 0}.as-result{border:1px solid #cad9e7;border-radius:8px;padding:8px;overflow-wrap:anywhere}.as-result img{width:100%;height:110px;object-fit:contain;background:#f1f5f9}.as-result small{display:block;margin:4px 0}
`;
const el=(tag,text,attrs={})=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;};
const textFromHTML=s=>new DOMParser().parseFromString(String(s||''),'text/html').body.textContent.trim().slice(0,300);
export function wikimediaImages(data){
 const items=Object.values(data?.query?.pages||{}).map(p=>{
  const i=p.imageinfo?.[0],m=i?.extmetadata||{},license=textFromHTML(m.LicenseShortName?.value);
  if(!i||!/^image\/(?:png|jpeg|webp|gif|svg\+xml)$/i.test(i.mime||'')||!/(?:^CC BY(?:-SA)?(?:\s|$)|^CC0(?:\s|$)|public domain)/i.test(license))return null;
  const src=url(i.url,'https://commons.wikimedia.org/'),thumb=url(i.thumburl||i.url,'https://commons.wikimedia.org/'),source=url(i.descriptionurl,'https://commons.wikimedia.org/');
  if(!src||!thumb||!source)return null;
  return {src,thumb,source,license,licenseUrl:url(m.LicenseUrl?.value,'https://commons.wikimedia.org/'),creator:textFromHTML(m.Artist?.value),caption:String(p.title||'Illustration').replace(/^File:/,'').replace(/\.[^.]+$/,'').replace(/_/g,' ')};
 }).filter(Boolean);
 return items;
}
function figureHTML(item){
 const f=el('figure'),img=el('img',null,{src:item.src,alt:item.caption||'Illustration'});f.append(img);
 if(item.caption||item.source||item.license){const cap=el('figcaption');cap.append(el('span',item.caption||'Illustration',{'data-as-caption':'1'}));if(item.creator)cap.append(document.createTextNode(' — '+item.creator));if(item.source)cap.append(document.createTextNode(' · '),el('a','Source',{href:item.source}));if(item.license)cap.append(document.createTextNode(' · '),item.licenseUrl?el('a',item.license,{href:item.licenseUrl}):document.createTextNode(item.license));f.append(cap);}
 return f.outerHTML;
}
export function mountAnswerStudio({textarea,saveButton,context,token,base=location.href,inlineHost,canEdit=()=>true,draftOwner='',initialMode='visual',onDraft}){
 if(!textarea||!canEdit())return;if(textarea.answerStudio)return textarea.answerStudio;
 if(!document.getElementById('answer-studio-css')){const style=el('style',css,{id:'answer-studio-css'});document.head.append(style);}
 const shell=el('section',null,{class:'answer-studio'}),modes=el('div',null,{class:'as-mode'}),tools=el('div',null,{class:'as-tools'}),body=el('div',null,{class:'as-body',contenteditable:'true',role:'textbox','aria-label':'Explanation editor','aria-multiline':'true'}),status=el('div',null,{class:'as-status',role:'status'});
 const anchor=document.createComment('answer-studio-position');textarea.before(anchor,shell);shell.append(modes,tools,body,textarea,status);textarea.classList.add('as-source');
 let pending=false,selected=null,range=null,mode='visual',replace=false,dirty=false,internal=false,disposed=false,placement=null,dialog=null,initial=textarea.value,original=initial;
 const canonical=new WeakMap(),say=s=>status.textContent=s;
 const draftKey='answer-studio:'+JSON.stringify([draftOwner,context.platform,context.exam||context.college,context.subject,context.id]);
 const versionKey=draftKey+':versions';
 let buffered=null,versions=[];try{buffered=JSON.parse(sessionStorage.getItem(draftKey)||'null');versions=JSON.parse(sessionStorage.getItem(versionKey)||'[]');if(!Array.isArray(versions))versions=[];}catch{}
 const alive=()=>!disposed&&anchor.isConnected&&canEdit()&&(!saveButton||saveButton.isConnected);
 const saveDraft=()=>{try{sessionStorage.setItem(draftKey,JSON.stringify({original,html:textarea.value}));}catch{}};
 const clearSelection=()=>{selected?.classList.remove('as-selected');selected=null;range=null;refreshImageTools();};
 const formatRaw=v=>sanitizeAnswer(fromText(v),base);
 const loadBody=()=>{try{body.innerHTML=formatRaw(textarea.value);return true;}catch(e){body.textContent=textarea.value;say(e.message);return false;}};
 function notifyDraft(){saveDraft();if(onDraft&&placement?.kind!=='screen'){internal=true;try{onDraft(textarea.value);}finally{internal=false;}}}
 function sync(){if(mode!=='visual'&&mode!=='preview')return;const clone=body.cloneNode(true),imgs=body.querySelectorAll('img');clone.querySelectorAll('img').forEach((img,i)=>{if(canonical.has(imgs[i]))img.src=canonical.get(imgs[i]);});textarea.value='<div>'+sanitizeAnswer(clone.innerHTML,base)+'</div>';dirty=true;notifyDraft();}
 const remember=()=>{const sel=getSelection();if(sel?.rangeCount&&body.contains(sel.anchorNode))range=sel.getRangeAt(0).cloneRange();};
 const restoreRange=()=>{body.focus();const sel=getSelection();if(range&&body.contains(range.commonAncestorContainer)){sel.removeAllRanges();sel.addRange(range);}else{const r=document.createRange();r.selectNodeContents(body);r.collapse(false);sel.removeAllRanges();sel.addRange(r);}return sel;};
 const insert=html=>{if(!alive())return false;if(mode!=='visual'&&!setMode('visual'))return false;const sel=restoreRange();const cleaned=sanitizeAnswer(html,base);if(!document.execCommand('insertHTML',false,cleaned)){const r=sel.getRangeAt(0),fragment=r.createContextualFragment(cleaned),last=fragment.lastChild;r.deleteContents();r.insertNode(fragment);if(last){r.setStartAfter(last);r.collapse(true);sel.removeAllRanges();sel.addRange(r);}}remember();sync();return true;};
 const button=(label,fn,parent=tools)=>{const b=el('button',label,{type:'button'});b.addEventListener('mousedown',e=>e.preventDefault());b.onclick=()=>{if(alive())fn();};parent.append(b);return b;};
 function setMode(next){
  if(!alive()||pending||dialog)return false;
  if(mode==='source'&&next!=='source'&&!loadBody())return false;
  if(mode!==next)clearSelection();
  mode=next;body.hidden=next==='source';textarea.hidden=next!=='source';textarea.style.display=next==='source'?'block':'none';
  body.contentEditable=String(next==='visual');tools.hidden=next!=='visual';
  for(const [b,m] of [[visual,'visual'],[source,'source'],[preview,'preview']])b.setAttribute('aria-pressed',String(next===m));
  say(next==='source'?'Original Markdown / HTML editor. Changes remain a draft until Save Live.':next==='preview'?'Student preview — not published yet.':'Visual editor — changes remain a draft until Save Live.');return true;
 }
 const visual=button('Visual editor',()=>setMode('visual'),modes),source=button('Markdown / HTML',()=>setMode('source'),modes),preview=button('Preview',()=>setMode('preview'),modes);
 function exitPlacement(){
  if(!placement)return;const place=placement;placement=null;
  if(place.kind==='screen'){place.holder.hidden=false;if(place.holder.isConnected){while(place.holder.firstChild)place.host.insertBefore(place.holder.firstChild,place.holder);place.holder.remove();}place.host.style.display=place.display;}
  shell.classList.remove('as-full','as-placed');if(anchor.isConnected){anchor.after(shell);if(onDraft&&dirty)notifyDraft();}else shell.remove();
  expand.textContent='Full screen';screen.textContent='Edit on screen';placeSave.hidden=true;
 }
 function showFull(){if(pending||dialog)return;if(placement?.kind==='full'){exitPlacement();return;}exitPlacement();if(!alive())return;placement={kind:'full'};document.body.append(shell);shell.classList.add('as-full');expand.textContent='Exit full screen';placeSave.hidden=false;}
 function showOnScreen(){
  if(!alive()||pending||dialog)return false;if(placement?.kind==='screen')return true;exitPlacement();
  const host=inlineHost?.();if(!host||!host.isConnected||host.contains(shell)){showFull();return false;}
  const holder=el('div');while(host.firstChild)holder.append(host.firstChild);holder.hidden=true;const display=host.style.display;host.append(holder,shell);host.style.display='block';placement={kind:'screen',host,holder,display};shell.classList.add('as-placed');screen.textContent='Return to editor';placeSave.hidden=false;shell.scrollIntoView({block:'start',behavior:'smooth'});return true;
 }
 const expand=button('Full screen',showFull,modes),screen=button('Edit on screen',()=>placement?.kind==='screen'?exitPlacement():showOnScreen(),modes);screen.hidden=!inlineHost;
 const placeSave=button('Save Live',()=>{if(!pending&&saveButton&&!saveButton.disabled)saveButton.click();},modes);placeSave.hidden=true;placeSave.className='as-save';
 function command(cmd,arg){if(mode!=='visual'||pending||dialog)return;restoreRange();document.execCommand(cmd,false,arg);remember();sync();}
 for(const [label,cmd,arg] of [['Bold','bold'],['Italic','italic'],['Underline','underline'],['Strike','strikeThrough'],['Bullets','insertUnorderedList'],['Numbered','insertOrderedList'],['Heading','formatBlock','h3'],['Undo','undo'],['Redo','redo'],['Clear format','removeFormat']])button(label,()=>command(cmd,arg));
 function selectTool(label,opts,cb){const select=el('select',null,{'aria-label':label});select.append(el('option',label,{value:''}));for(const [v,name] of opts)select.append(el('option',name,{value:v}));select.onpointerdown=remember;select.onchange=()=>{const v=select.value;select.value='';if(v&&alive())cb(v);};tools.append(select);}
 selectTool('Highlight',Object.entries(hlColors).map(([k,v])=>[v,k]),v=>command('hiliteColor',v));
 selectTool('Text colour',[['#dc2626','Red'],['#2563eb','Blue'],['#059669','Green'],['#7c3aed','Purple'],['#d97706','Orange'],['#172b45','Default']],v=>command('foreColor',v));
 selectTool('Text size',[['12px','Small'],['16px','Normal'],['20px','Large'],['24px','Extra large']],v=>{if(!range||range.collapsed||!body.contains(range.commonAncestorContainer))return say('Select text first.');restoreRange();const tag=el('span');tag.style.fontSize=v;try{range.surroundContents(tag);}catch{tag.append(range.extractContents());range.insertNode(tag);}sync();});
 button('Callout',()=>insert('<div class="mpp-callout-box"><strong>Key point:</strong> </div><p><br></p>'));
 button('Table',()=>insert('<table><thead><tr><th>Heading 1</th><th>Heading 2</th></tr></thead><tbody><tr><td>Value</td><td>Value</td></tr></tbody></table><p><br></p>'));
 function openDialog(title,build){
  if(pending||dialog||!alive())return;remember();const bg=el('div',null,{class:'as-dialog'}),panel=el('section',null,{class:'as-dialog-panel',role:'dialog','aria-modal':'true','aria-label':title}),head=el('div',null,{class:'as-row'});head.append(el('h3',title));const x=el('button','Close',{type:'button'});head.append(x);panel.append(head);bg.append(panel);document.body.append(bg);dialog=bg;
  const close=()=>{if(dialog===bg)dialog=null;bg.remove();};x.onclick=close;bg.onclick=e=>{if(e.target===bg)close();};build(panel,close);return close;
 }
 function inputField(panel,label,placeholder='',value='',type='text'){const l=el('label',label),i=el('input',null,{type,placeholder});i.value=value;l.append(i);panel.append(l);return i;}
 function dialogButton(parent,label,action){const b=el('button',label,{type:'button'});b.onclick=action;parent.append(b);return b;}
 const picker=el('input',null,{type:'file',accept:'image/*',multiple:'',hidden:''});shell.append(picker);
 const add=button('Upload image',()=>{if(mode==='visual'&&!pending){remember();replace=false;picker.multiple=true;picker.click();}});
 const rep=button('Replace image',()=>{if(mode==='visual'&&!pending&&selected){replace=true;picker.multiple=false;picker.click();}});
 const del=button('Remove image',()=>{if(mode==='visual'&&!pending&&selected){const fig=selected.closest('figure');if(fig&&body.contains(fig))fig.remove();else selected.remove();clearSelection();sync();}});
 const imageOptions=button('Image settings',()=>{if(!selected)return;const img=selected,fig=img.closest('figure');openDialog('Image settings',(panel,close)=>{const c=inputField(panel,'Caption','Optional caption',fig?.querySelector('[data-as-caption]')?.textContent||img.alt),size=inputField(panel,'Width (%)','25–100',parseInt(img.style.width)||100,'number');size.min=25;size.max=100;const align=el('select',null,{'aria-label':'Alignment'});for(const a of ['left','center','right'])align.append(el('option',a,{value:a}));align.value=img.style.marginLeft==='auto'?(img.style.marginRight==='auto'?'center':'right'):'left';panel.append(align);dialogButton(panel,'Apply',()=>{if(!body.contains(img))return close();img.style.width=Math.max(25,Math.min(100,Number(size.value)||100))+'%';img.style.display='block';img.style.marginLeft=align.value==='left'?'0':'auto';img.style.marginRight=align.value==='right'?'0':'auto';if(c.value.trim()){let f=img.closest('figure');if(!f){f=el('figure');img.before(f);f.append(img);}let cap=f.querySelector('figcaption');if(!cap){cap=el('figcaption');f.append(cap);}if(cap.querySelector('a')){const existing=cap.querySelector('[data-as-caption]');if(existing)existing.textContent=c.value;else cap.prepend(el('span',c.value+' · ',{'data-as-caption':'1'}));}else cap.textContent=c.value;img.alt=c.value;}close();sync();});});});
 function refreshImageTools(){if(typeof rep==='undefined')return;rep.disabled=del.disabled=imageOptions.disabled=!selected||pending;}
 refreshImageTools();
 button('Search images',()=>{const query=String(getSelection()?.toString()||'').trim().slice(0,120);openDialog('Find medical images',(panel,close)=>{
  const q=inputField(panel,'Search Wikimedia Commons','e.g. Inguinal canal anatomy',query),actions=el('div',null,{class:'as-row'}),results=el('div',null,{class:'as-results'}),msg=el('p','Choose open-license illustrations. Source and licence are included.'),picked=new Map();panel.append(actions,msg,results);
  const go=dialogButton(actions,'Search',async()=>{const term=q.value.trim();if(!term)return;go.disabled=true;msg.textContent='Searching…';results.replaceChildren();picked.clear();try{const api=new URL('https://commons.wikimedia.org/w/api.php');api.search=new URLSearchParams({action:'query',generator:'search',gsrnamespace:'6',gsrlimit:'20',gsrsearch:term,prop:'imageinfo',iiprop:'url|mime|extmetadata',iiurlwidth:'480',format:'json',origin:'*'});const resp=await fetch(api,{signal:AbortSignal.timeout(15000)});if(!resp.ok)throw Error('Image search unavailable.');const found=wikimediaImages(await resp.json());if(!dialog||!panel.isConnected)return;msg.textContent=found.length?'Select one or more illustrations; check the source licence.':'No matching supported open-license images. Try a broader term.';for(const item of found){const card=el('div',null,{class:'as-result'}),image=el('img',null,{src:item.thumb,alt:item.caption,loading:'lazy'}),label=el('label'),check=el('input',null,{type:'checkbox'});check.onchange=()=>{check.checked?picked.set(item.src,item):picked.delete(item.src);};label.append(check,document.createTextNode(' '+item.caption));card.append(image,label,el('small',item.license),el('a','View source',{href:item.source,target:'_blank',rel:'noopener noreferrer'}));results.append(card);}}catch(e){msg.textContent=e.message;}finally{go.disabled=false;}});
  dialogButton(actions,'Google Images',()=>{const term=q.value.trim();if(term)window.open('https://www.google.com/search?tbm=isch&q='+encodeURIComponent(term),'_blank','noopener,noreferrer');});
  dialogButton(actions,'Insert selected',()=>{if(!picked.size)return;const html=[...picked.values()].map(figureHTML).join('')+'<p><br></p>';close();insert(html);});
  q.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();go.click();}});
 });});
 button('Attach URL / media',()=>openDialog('Attach image, audio, video or document',(panel,close)=>{
  const kind=el('select',null,{'aria-label':'Media type'});for(const [v,t] of [['image','Image'],['video','Video / YouTube'],['audio','Audio'],['doc','PDF / document'],['link','Web link']])kind.append(el('option',t,{value:v}));panel.append(kind);
  const address=inputField(panel,'HTTPS URL','https://…','','url'),caption=inputField(panel,'Caption or link title','Optional'),rights=el('label'),check=el('input',null,{type:'checkbox'});rights.append(check,document.createTextNode(' I have permission to display or link to this material.'));panel.append(rights);
  dialogButton(panel,'Insert',()=>{const u=url(address.value,base);if(!u||!address.value.startsWith('https://'))return say('Enter a valid HTTPS URL.');if(!check.checked){rights.style.color='#b91c1c';return;}const t=caption.value.trim()||({image:'Illustration',video:'Watch video',audio:'Listen audio',doc:'View document',link:'Open link'})[kind.value];const html=kind.value==='image'?figureHTML({src:u,caption:t}):el('p').appendChild(el('a',t,{href:u})).outerHTML;close();insert(html+'<p><br></p>');});
 }));
 if(window.MPPToolkit?.openMediaPicker)button('Classic media search',()=>{if(pending)return;remember();const q=String(getSelection()?.toString()||'').trim().slice(0,120);window.MPPToolkit.openMediaPicker({studioMode:true,suggestedQuery:q,onInsertCustom(spec){if(!alive()||!confirm('Insert these media items? Confirm you have permission to display them.'))return;const list=(spec.items||[]).filter(x=>url(x.url,base));const html=list.map(x=>spec.kind==='images'?figureHTML({src:url(x.url,base),caption:x.caption||spec.label}):el('a',x.caption||spec.label||'Open media',{href:url(x.url,base)}).outerHTML).join('<br>');insert(html+'<p><br></p>');}});});
 button('Paste Markdown / HTML',()=>openDialog('Paste formatted answer',(panel,close)=>{const raw=el('textarea',null,{rows:'10',placeholder:'Paste ChatGPT / Gemini output here'});panel.append(raw);dialogButton(panel,'Insert formatted text',()=>{try{const html=formatRaw(raw.value);close();insert(html);}catch(e){say(e.message);}});raw.focus();}));
 if(buffered?.original===initial&&typeof buffered.html==='string'&&buffered.html!==initial)button('Restore draft',()=>{if(pending)return;textarea.value=buffered.html;dirty=true;loadBody();notifyDraft();say('Draft restored — Save Live to publish.');},modes);
 button('History',()=>openDialog('Previous answers on this device',(panel,close)=>{panel.append(el('p','Up to five successful previous saves in this browser session. Existing server undo remains separate.'));if(!versions.length)panel.append(el('p','No saved versions in this session.'));versions.forEach(v=>{const row=el('div',null,{class:'as-row'});row.append(el('span',new Date(v.at).toLocaleString()));dialogButton(row,'Restore as draft',()=>{if(typeof v.text!=='string')return;close();textarea.value=v.text;dirty=true;loadBody();notifyDraft();});panel.append(row);});}),modes);
 async function files(list,replaceTarget){
  if(pending||mode!=='visual'||!list.length||!alive())return;pending=true;if(saveButton)saveButton.disabled=true;add.disabled=rep.disabled=del.disabled=imageOptions.disabled=true;
  try{for(const file of list){if(!alive())throw Error('Question or admin session changed.');say('Compressing and uploading image…');const old=replaceTarget&&(canonical.get(replaceTarget)||replaceTarget.src);const result=await upload(file,context,token,old);
   if(!alive()||!shell.isConnected)throw Error('Question changed. Image uploaded but not inserted.');
   if(replaceTarget){canonical.set(replaceTarget,result.url);replaceTarget.src=result.previewUrl||result.url;sync();}else insert(figureHTML({src:result.url,caption:file.name.replace(/\.[^.]+$/,'')||'Illustration'})+'<p><br></p>');
   say(result.purgeRequested?'Image saved. CDN refresh requested.':'Image uploaded. Save Live publishes the answer.');
  }}catch(e){say(e.message);}finally{pending=false;add.disabled=false;refreshImageTools();if(saveButton?.isConnected)saveButton.disabled=false;}
 }
 picker.onchange=()=>{const list=[...picker.files],target=replace?selected:null;picker.value='';files(list,target);};
 body.addEventListener('click',e=>{selected?.classList.remove('as-selected');selected=e.target.tagName==='IMG'?e.target:null;if(selected)selected.classList.add('as-selected');refreshImageTools();remember();});
 body.addEventListener('keyup',remember);body.addEventListener('mouseup',remember);body.addEventListener('input',()=>{if(mode==='visual'&&!pending){remember();sync();}});
 body.addEventListener('paste',e=>{if(mode!=='visual'||pending||!alive()){e.preventDefault();return;}const cb=e.clipboardData;if(!cb)return;e.preventDefault();const list=[...cb.files].filter(x=>x.type.startsWith('image/'));try{const html=cb.getData('text/html'),plain=cb.getData('text/plain');if(html||plain)insert(sanitizeAnswer(clipboardAnswer(html,plain),base));if(list.length)files(list,null);}catch(err){say(err.message);}});
 textarea.addEventListener('input',()=>{if(internal||disposed)return;dirty=true;saveDraft();if(mode!=='source')loadBody();});
 const keyHandler=e=>{if(e.key==='Escape'){if(dialog){dialog.remove();dialog=null;}else if(placement)exitPlacement();}};
 document.addEventListener('keydown',keyHandler);
 function dispose(){if(disposed)return;disposed=true;dialog?.remove();document.removeEventListener('keydown',keyHandler);observer.disconnect();if(placement?.kind==='screen'&&placement.holder.isConnected){while(placement.holder.firstChild)placement.host.insertBefore(placement.holder.firstChild,placement.holder);placement.holder.remove();}shell.remove();}
 const observer=new MutationObserver(()=>{if(!anchor.isConnected||!canEdit()||saveButton&&!saveButton.isConnected||placement?.kind==='screen'&&!shell.isConnected)dispose();});observer.observe(document.body,{childList:true,subtree:true});
 const instance={prepare(){if(pending||dialog||!alive()){say('Finish the current operation before saving.');return false;}if(dirty&&mode!=='source')sync();if(dirty&&mode==='source'){try{textarea.value='<div>'+formatRaw(textarea.value)+'</div>';notifyDraft();}catch(e){say(e.message);return false;}}return true;},markSaved(){try{if(original!==textarea.value){versions=[{at:Date.now(),text:original},...versions].slice(0,5);sessionStorage.setItem(versionKey,JSON.stringify(versions));}sessionStorage.removeItem(draftKey);}catch{}original=textarea.value;dirty=false;exitPlacement();},showOnScreen,showFull,returnToEditor:exitPlacement,get dirty(){return dirty;}};
 textarea.answerStudio=instance;loadBody();setMode(initialMode==='source'?'source':'visual');return instance;
}
