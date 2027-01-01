import {isAdminUser} from './roles.mjs';

// Export commands are shortcuts, never credentials.
export const canExportCombined=({user,admin,combined,owner,ready})=>
 combined===true&&admin===true&&ready===true&&!!owner&&user?.uid===owner&&isAdminUser(user);
export const normalizeExportCommand=value=>{
 const code=String(value||'').toLowerCase().replace(/\s+/g,'');
 return ['outline','777pankaj'].includes(code)?'copy':['structured','777calm','777call'].includes(code)?'json':['studysheet','study-sheet','777print'].includes(code)?'print':null;
};
const array=value=>Array.isArray(value)?value:[];
const idOf=q=>String(q.uid||q.id||q.q||'');
const unique=list=>[...new Map(list.filter(q=>q&&idOf(q)).map(q=>[idOf(q).toUpperCase(),q])).values()];
export function linkedExportGroups(text,resolve){
 const groups=[],missing=new Set();
 for(const line of String(text||'').split('\n').map(v=>v.trim()).filter(Boolean)){
  const colon=line.indexOf(':');
  const title=colon<0?'Linked Concept':line.slice(0,colon).trim()||'Linked Concept';
  const ids=(colon<0?line:line.slice(colon+1)).split(',').map(v=>v.trim()).filter(Boolean);
  const questions=[];
  for(const id of ids){const q=resolve(id);if(q)questions.push(q);else missing.add(id);}
  if(questions.length)groups.push({title,questions:unique(questions)});
 }
 if(missing.size)throw Error('Unresolved or ambiguous QIDs: '+[...missing].join(', ')+'. Load the relevant banks or use their exact reference IDs.');
 return groups;
}
export function recordForExport(q,{linked=false}={}){
 const type=q.kind==='Theory'||q.type==='Theory'?'Theory':q.kind==='MCQ'||q.type==='MCQ'||array(q.options).length>=2?'MCQ':'Theory';
 const record={q:String(q.q||q.id||q.uid),uid:idOf(q),type,stem:String(q.stem||''),source:String(q.source||q.examKey||''),subject:String(q.subject||''),chapter:q.chapter||array(q.chapters).join(' / ')||'General',examBatch:String(q.year||q.examBatch||q.batch||''),ans_key:String(q.ans_key||'')};
 if(q.matchedKey)record.bank=String(q.matchedKey);
 if(type==='MCQ')record.options=array(q.options).map(String);
 if(q.img)record.img=Array.isArray(q.img)?q.img.map(String):String(q.img);
 if(!linked){record.explanation=String(q.explanation||q.answer||'');}
 return record;
}
export function buildExport(groups,{subject,linked=false,stripHtml}){
 const questions=unique(groups.flatMap(g=>g.questions)),qnaData=questions.map(q=>recordForExport(q,{linked}));
 if(!qnaData.length)throw Error('No questions match this export.');
 const byId=new Map(qnaData.map(q=>[q.uid.toUpperCase(),q]));
 const prompt='Analyze these previous-year questions and generate a concise exam-oriented study checklist. Use color-coded numbered headings (🔴🟠🟡🟢) in the format “🔴 1. Topic Name (xN)”, where xN counts DISTINCT THEORY questions only. Under each heading include exactly one checkbox line (☐) of compressed keywords (no explanations), followed by one bracketed code line [theory QIDs | MCQ QIDs]. Order topics by theory count only; place MCQ-only topics last. Assign each supplied reference ID exactly once to its dominant topic. Preserve reference IDs exactly and avoid redundancy.';
 const lines=linked?[]:[prompt,''];
 for(const group of groups){
  if(linked&&group.title!=='Linked Concept')lines.push('=== '+group.title.toUpperCase()+' ===');
  for(const [i,q] of unique(group.questions).entries()){
   const r=byId.get(idOf(q).toUpperCase());if(!r)continue;
   // Use collision-safe viewer references; retain the familiar native QID and exam label.
   const label=r.q===r.uid?r.uid:r.uid+' ('+r.q+')';
   lines.push((linked?(i+1)+'. ['+label+']':'Q '+label+' ['+r.type+']')+' ['+r.examBatch+']: '+stripHtml(r.stem));
   for(const [j,opt] of array(r.options).entries())lines.push('   '+String.fromCharCode(65+j)+') '+stripHtml(opt));
   lines.push('');
  }
 }
 const payload={subject,source:'Combined Study (loaded banks)',totalQuestions:qnaData.length,qnaData};
 if(linked)payload.topicGroups=groups.map(g=>({topicTitle:g.title,qids:unique(g.questions).map(idOf)}));
 return {text:lines.join('\n').trim(),payload};
}
export function htmlToExportText(value){
 const doc=new DOMParser().parseFromString(String(value||''),'text/html');
 doc.querySelectorAll('script,style,iframe,object').forEach(n=>n.remove());
 doc.querySelectorAll('br,hr').forEach(n=>n.replaceWith(doc.createTextNode('\n')));
 doc.querySelectorAll('p,div,li,tr,h1,h2,h3,h4,h5,h6').forEach(n=>n.append(doc.createTextNode('\n')));
 doc.querySelectorAll('td,th').forEach(n=>n.append(doc.createTextNode(' ')));
 return doc.body.textContent.replace(/[^\S\n]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim();
}

// 777Print deliberately uses its own narrow record projection. Never serialize
// the ordinary JSON export (it includes keys and explanations) into a print tab.
export function printRecords(groups){
 const list=unique(groups.flatMap(g=>g.questions));
 if(!list.length)throw Error('No questions match this print.');
 return list.map(q=>({
  q:String(q.q||q.id||q.uid),uid:idOf(q),source:String(q.source||q.examKey||''),
  exam:String(q.year||q.examBatch||q.batch||''),stem:String(q.stem||''),
  options:q.kind==='Theory'||q.type==='Theory'?[]:array(q.options).map(String),
  images:(Array.isArray(q.img)?q.img:q.img&&typeof q.img==='object'?Object.values(q.img):[q.img||q.image]).filter(v=>typeof v==='string'&&v.trim())
 }));
}

export const PRINT_CSS=`
@page{size:A4 portrait;margin:6mm 5mm 20mm 13mm;@top-right{content:counter(page);font:7.7pt "DejaVu Sans Condensed",Arial,sans-serif;color:#0f2b52}}
@page :right{margin-left:13mm;margin-right:5mm}
@page :left{margin-left:5mm;margin-right:13mm}
*{box-sizing:border-box}
html{color:#111827;background:#fff;font-family:"DejaVu Sans Condensed","Arial Narrow",Arial,sans-serif;font-size:8.3pt;line-height:1.12}
body{margin:0;overflow-wrap:anywhere}
.print-heading{color:#0f2b52;font-size:10pt;font-weight:700;margin:0 0 2mm;border-bottom:.3mm solid #0f2b52;padding-bottom:1mm}
.questions{column-count:2;column-gap:3.5mm;column-rule:.2mm solid #94a3b8}
.question{margin:0 0 1.7mm;break-inside:avoid;page-break-inside:avoid}
.qid{color:#0f2b52;font-weight:700;font-size:7.7pt;margin-bottom:.4mm;break-after:avoid}
.exam{color:#146b70;font-weight:400}
.stem,.option-text{white-space:pre-line}
.stem{margin:0 0 .6mm}
.option{display:flex;align-items:flex-start;gap:1mm;margin:0 0 .35mm;break-inside:avoid}
.option b{flex:none;min-width:3mm}.option-text{flex:1;min-width:0}
p,ul,ol,blockquote,pre{margin:.5mm 0}ul,ol{padding-left:4mm}
h1,h2,h3,h4,h5,h6{font-size:1em;margin:.6mm 0;color:#0f2b52}
img{display:block;width:auto;height:auto;max-width:min(100%, 46mm);max-height:36mm;object-fit:contain;margin:.8mm auto;break-inside:avoid}
figure{margin:.7mm 0}figcaption{font-size:7.7pt}
table{width:100%;border-collapse:collapse;table-layout:auto;font-size:7.7pt;margin:.7mm 0}
td,th{padding:.55mm;border:.15mm solid #94a3b8;vertical-align:top;overflow-wrap:anywhere}
th{font-weight:bold;color:#0f2b52}thead{display:table-header-group}tr{break-inside:avoid}
pre,code{white-space:pre-wrap;overflow-wrap:anywhere;font-size:.95em}
.print-controls{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:12px;font:13px Arial,sans-serif;background:#f1f5f9;border-bottom:1px solid #cbd5e1;color:#334155}
.print-controls button{padding:10px 16px;background:#0f2b52;color:white;border:0;border-radius:8px;font-weight:bold;cursor:pointer}.print-controls button:disabled{opacity:.55}
@media screen{body{background:#e2e8f0}.print-sheet{padding:6mm 5mm 20mm 13mm;max-width:210mm;min-height:297mm;margin:16px auto;background:white;box-shadow:0 2px 8px #0002}.questions{column-fill:balance}}
@media screen and (max-width:600px){.print-sheet{margin:0;padding:10px 12px;min-height:0}.questions{column-count:1;column-rule:none}}
@media print{html,body{background:#fff!important;margin:0!important;padding:0!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}.print-controls{display:none!important}.print-sheet{margin:0;padding:0;max-width:none;min-height:0}.questions{column-fill:auto}}
`;
const PRINT_TAGS=new Set('P DIV SPAN B STRONG I EM U S DEL SUB SUP UL OL LI TABLE THEAD TBODY TFOOT TR TH TD CAPTION COLGROUP COL BR HR H1 H2 H3 H4 H5 H6 BLOCKQUOTE PRE CODE FIGURE FIGCAPTION IMG'.split(' '));
const PRINT_DROP=new Set('SCRIPT STYLE IFRAME OBJECT EMBED SVG MATH FORM INPUT BUTTON LINK META TEXTAREA NOSCRIPT TEMPLATE'.split(' '));
function printImageURL(value,base){
 if(!value)return '';
 try{const u=new URL(value,base);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}
}
function printImage(doc,value,base,alt='Question figure'){
 const src=printImageURL(value,base);
 if(!src)return null;
 const img=doc.createElement('img');img.src=src;img.alt=alt;img.referrerPolicy='no-referrer';return img;
}
// Rebuild from an inert parsed document, allowing only structural formatting.
// No inline colors/classes, event handlers, links, or answer-reveal controls.
export function appendPrintMarkup(doc,parent,value,base){
 const parsed=new DOMParser().parseFromString(String(value||''),'text/html');
 function visit(n,target){
  if(n.nodeType===3){target.append(doc.createTextNode(n.textContent));return;}
  if(n.nodeType!==1||PRINT_DROP.has(n.tagName))return;
  if(n.tagName==='IMG'){
   const img=printImage(doc,n.getAttribute('src'),base,n.getAttribute('alt')||'Question figure');
   if(img)target.append(img);return;
  }
  if(!PRINT_TAGS.has(n.tagName)){for(const child of n.childNodes)visit(child,target);return;}
  const el=doc.createElement(n.tagName.toLowerCase());
  for(const name of ['rowspan','colspan','span','start','value']){
   if(!(['TD','TH'].includes(n.tagName)&&['rowspan','colspan'].includes(name)||['COL','COLGROUP'].includes(n.tagName)&&name==='span'||n.tagName==='OL'&&name==='start'||n.tagName==='LI'&&name==='value'))continue;
   const v=Number(n.getAttribute(name));if(Number.isInteger(v)&&v>0&&v<=1000)el.setAttribute(name,String(v));
  }
  for(const child of n.childNodes)visit(child,el);
  target.append(el);
 }
 for(const child of parsed.body.childNodes)visit(child,parent);
}
export function renderPrintSheet(doc,records,{subject,base}){
 const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const sheet=el('main','print-sheet'),heading=el('h1','print-heading',String(subject||'Combined Study')+' · '+records.length+' questions');
 sheet.append(heading);const questions=el('div','questions');
 for(const record of records){
  const item=el('article','question');
  const qid=el('div','qid',record.q);
  if(record.exam||record.source)qid.append(el('span','exam',' · '+(record.exam||record.source)));
  item.append(qid);
  const recordBase=record.source.startsWith('prof:')?'https://mbbsprofsprep.github.io/MBBS-PROFS-PREP/':base;
  const stem=el('div','stem');appendPrintMarkup(doc,stem,record.stem,recordBase);item.append(stem);
  const seen=new Set([...stem.querySelectorAll('img')].map(img=>img.src));
  for(const src of record.images){const img=printImage(doc,src,recordBase);if(img&&!seen.has(img.src)){seen.add(img.src);item.append(img);}}
  for(const [index,option] of record.options.entries()){
   const row=el('div','option'),label=el('b','',String.fromCharCode(65+index)+'.'),content=el('div','option-text');
   appendPrintMarkup(doc,content,option,recordBase);row.append(label,content);item.append(row);
  }
  questions.append(item);
 }
 sheet.append(questions);return sheet;
}

export function openCombinedPrint(groups,{subject,valid,base=location.href}){
 if(!valid())return null;
 const records=printRecords(groups);
 const preview=window.open('','_blank');
 if(!preview)throw Error('Allow pop-ups for MedPYQ to open Study Sheet.');
 try{
  preview.opener=null;
  const doc=preview.document;doc.title='MedPYQ Study Sheet - '+subject;
  const charset=doc.createElement('meta');charset.setAttribute('charset','utf-8');
  const viewport=doc.createElement('meta');viewport.name='viewport';viewport.content='width=device-width, initial-scale=1';
  const style=doc.createElement('style');style.textContent=PRINT_CSS;doc.head.append(charset,viewport,style);
  const controls=doc.createElement('div');controls.className='print-controls';
  const button=doc.createElement('button');button.type='button';button.textContent='Print / Save PDF';button.disabled=true;
  const status=doc.createElement('span');status.textContent='Preparing question figures…';
  controls.append(button,status);doc.body.replaceChildren(controls,renderPrintSheet(doc,records,{subject,base}));
  button.addEventListener('click',()=>{if(valid()&&!preview.closed){preview.focus();preview.print();}else preview.close();});
  const images=[...doc.images];
  const ready=Promise.all(images.map(img=>img.complete?Promise.resolve():new Promise(resolve=>{
   img.addEventListener('load',resolve,{once:true});img.addEventListener('error',resolve,{once:true});
  })));
  // Do not silently print before figures are loaded. If loading fails, the
  // preview remains available and explicitly warns before manual printing.
  let timer;
  Promise.race([Promise.all([ready,doc.fonts?.ready]),new Promise(resolve=>timer=setTimeout(resolve,12000))]).then(()=>{
   clearTimeout(timer);
   if(preview.closed)return;if(!valid()){preview.close();return;}
   const missing=images.filter(img=>!img.complete||!img.naturalWidth).length;
   button.disabled=false;
   status.textContent=missing?missing+' figure(s) not loaded. Review the preview before printing.':'A4 portrait · mirrored duplex margins · 2 columns in print · turn off browser headers/footers.';
  }).catch(()=>{if(!preview.closed){button.disabled=false;status.textContent='Review the preview and figures before printing.';}});
  preview.focus();return preview;
 }catch(error){preview.close();throw error;}
}
