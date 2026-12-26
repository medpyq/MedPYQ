import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {getAuth,onAuthStateChanged,signInWithCustomToken,signOut,setPersistence,inMemoryPersistence} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {getFunctions,httpsCallable} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-functions.js';
import {getDatabase,ref,get,set,update,onValue} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js';
import {isAdminUser,loadPlusGrant,plusEmailKey,hasPlusGrant} from './roles.mjs';
import {COLLEGES,EXAM_LABELS,SUBJECT_LABELS,profAliases,sourceLabel,normalizeProf,normalizePG,dedupeQuestions,filterQuestions,navigatorState} from './combined-study.mjs';
import {mapLimit} from './app-core.mjs';
import {applyCorrection,correctionFor,indexConcepts} from './question-sync.mjs';
const medApp=initializeApp({apiKey:'AIzaSyAp8tKgVyc6PC-yt0Nv4nOOtH8B8jCaSYE',authDomain:'medpyq-elearning.firebaseapp.com',projectId:'medpyq-elearning',databaseURL:'https://medpyq-elearning-default-rtdb.firebaseio.com'});
const profApp=initializeApp({apiKey:'AIzaSyDvPdEhkK1VDkuAqIhlSXPL2MXxlv7Mo9c',authDomain:'mbbs-profs-prep48c.firebaseapp.com',projectId:'mbbs-profs-prep48c',databaseURL:'https://mbbs-profs-prep48c-default-rtdb.firebaseio.com'},'ProfsCombined');
const auth=getAuth(medApp),db=getDatabase(medApp),profAuth=getAuth(profApp),profDB=getDatabase(profApp);
const $=id=>document.getElementById(id),read=async (database,path)=>(await get(ref(database,path))).val();
let user=null,authorized=false,admin=false,grantStop=null,grantTimer,subject=null,cache=new Map(),questions=[],filtered=[],progress={},bookmarks={},links={},index=0,cardMode=false,version=0,observer=null,timers=new Map(),pendingWrites={},flushTimer,plusExpiry=0;
let profUser=null,profReady=false,bridgeExpiry=0,bridgeOwner=null,bridgePending=null;const openBridge=httpsCallable(getFunctions(medApp,"us-central1"),"openProfsBridge");const pageSize=20;
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
function rich(target,html,source){
 const parsed=new DOMParser().parseFromString(String(html||''),'text/html'),base=source.startsWith('prof:')?'https://mbbsprofsprep.github.io/MBBS-PROFS-PREP/':location.href;
 const allowed=new Set(['P','BR','B','STRONG','I','EM','U','SUB','SUP','UL','OL','LI','TABLE','TBODY','THEAD','TR','TH','TD','H1','H2','H3','H4','BLOCKQUOTE','PRE','CODE','DIV','SPAN','IMG','HR']);
 function copy(node,parent){
  if(node.nodeType===3){parent.append(document.createTextNode(node.textContent));return;}if(node.nodeType!==1)return;
  if(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','SVG','MATH','FORM','INPUT','BUTTON'].includes(node.tagName))return;
  if(!allowed.has(node.tagName)){for(const c of node.childNodes)copy(c,parent);return;}
  const n=document.createElement(node.tagName.toLowerCase());if(node.tagName==='IMG'){try{const url=new URL(node.getAttribute('src')||'',base);if(url.protocol!=='https:')return;n.src=url.href;n.loading='lazy';n.alt=node.getAttribute('alt')||'Question figure';}catch{return;}}
  if(['TD','TH'].includes(node.tagName)){for(const k of ['colspan','rowspan']){const v=Number(node.getAttribute(k));if(v>0&&v<30)n.setAttribute(k,String(v));}}
  for(const c of node.childNodes)copy(c,n);parent.append(n);
 }
 target.replaceChildren();for(const n of parsed.body.childNodes)copy(n,target);
}
function checks(container,values,label,selected=[]){container.replaceChildren();for(const v of values){const l=el('label'),c=el('input');c.type='checkbox';c.value=v;c.checked=selected.includes(v);l.append(c,el('span',label(v)));container.append(l);}}
const selected=id=>[...$(id).querySelectorAll('input:checked')].map(i=>i.value);
function stopRead(){observer?.disconnect();observer=null;timers.forEach(t=>clearTimeout(t));timers.clear();}
function lock(message){authorized=false;bridgeExpiry=0;bridgeOwner=null;profUser=null;signOut(profAuth).catch(()=>{});version++;stopRead();clearTimeout(grantTimer);grantStop?.();grantStop=null;cache.clear();questions=[];filtered=[];progress={};bookmarks={};links={};pendingWrites={};clearTimeout(flushTimer);$('results').replaceChildren();$('app').hidden=true;$('navigator').hidden=true;$('status').textContent=message;}
function scheduleExpiry(){clearTimeout(grantTimer);if(admin)return;grantTimer=setTimeout(()=>{if(Date.now()>=plusExpiry)lock('Plus access expired. Return to MedPYQ.');else scheduleExpiry();},Math.min(Math.max(0,plusExpiry-Date.now()+10),2147483647));}
onAuthStateChanged(auth,async u=>{
 lock('Checking Admin / Plus access…');user=u;if(!u){$('status').textContent='Sign in on MedPYQ first.';return;}
 admin=isAdminUser(u);const grant=admin?null:await loadPlusGrant(u,key=>read(db,'plus_members/'+key));
 if(auth.currentUser?.uid!==u.uid)return;if(!admin&&!grant){lock('This area is reserved for Admin and Plus members.');return;}
 authorized=true;plusExpiry=grant?.expiresAt||0;$('role').textContent=admin?'Admin':'Plus';$('status').textContent='';$('app').hidden=false;renderSubjects();if(!admin){scheduleExpiry();grantStop=onValue(ref(db,'plus_members/'+plusEmailKey(u.email)),snap=>{if(!hasPlusGrant(u,snap.val()))lock('Plus access has expired or been revoked.');else{plusExpiry=snap.val().expiresAt;scheduleExpiry();}},()=>lock('Unable to verify Plus access.'));}
});
await setPersistence(profAuth,inMemoryPersistence);profReady=true;
async function ensureProfs(){
 if(!authorized||!profReady||!user)throw Error('MedPYQ Admin or Plus required');
 const uid=user.uid;
 if(bridgeOwner===uid&&profAuth.currentUser&&bridgeExpiry>Date.now()+30000)return profAuth.currentUser;
 if(bridgePending?.uid===uid)return bridgePending.promise;
 const promise=(async()=>{
  $('profs-connected').textContent='Connecting Profs Prep…';
  try{
   const {data}=await openBridge();
   if(!authorized||auth.currentUser?.uid!==uid)throw Error('Session changed');
   if(typeof data?.token!=='string'||typeof data.expiresAt!=='number'||data.expiresAt<=Date.now())throw Error('Invalid bridge lease');
   const credential=await signInWithCustomToken(profAuth,data.token);
   if(!authorized||auth.currentUser?.uid!==uid){await signOut(profAuth);throw Error('Session changed');}
   bridgeOwner=uid;bridgeExpiry=data.expiresAt;profUser=credential.user;
   $('profs-connected').textContent='Profs Prep connected';return profUser;
  }catch(e){$('profs-connected').textContent='Profs Prep unavailable — retry';throw e;}
 })();
 bridgePending={uid,promise};
 try{return await promise;}finally{if(bridgePending?.promise===promise)bridgePending=null;}
}
$('profs-connect').onclick=async()=>{try{await ensureProfs();if(subject)await discoverColleges();}catch{$('source-status').textContent='Profs Prep connection unavailable. MedPYQ sources remain available.';}};
function renderSubjects(){$('home').hidden=false;$('workspace').hidden=true;$('subjects').replaceChildren();for(const [key,label] of Object.entries(SUBJECT_LABELS)){const b=el('button',label,'subject');b.onclick=()=>openSubject(key);$('subjects').append(b);}}
let collegeKeys=[...COLLEGES];async function discoverColleges(){try{await ensureProfs();const meta=await read(profDB,'bank_meta');if(!authorized)return;const extra=Object.keys(meta||{}).filter(k=>/^[a-z0-9_-]+$/.test(k));collegeKeys=[...new Set([...COLLEGES,...extra])];const old=selected('colleges');checks($('colleges'),collegeKeys,k=>sourceLabel('prof:'+k),old);}catch{}}
let curriculum=null;
async function openSubject(key){if(!authorized)return;version++;await flush();stopRead();subject=key;questions=[];filtered=[];progress={};links={};index=0;$('home').hidden=true;$('workspace').hidden=false;$('subject-title').textContent=SUBJECT_LABELS[key];$('filters').hidden=true;$('results').replaceChildren();$('pager').hidden=true;$('source-status').textContent='Select colleges and exams, then load.';checks($('colleges'),collegeKeys,k=>sourceLabel('prof:'+k),['deoghar']);const defaultExam=(localStorage.getItem('selectedExam')||'neet-pg').toLowerCase();checks($('exams'),Object.keys(EXAM_LABELS),e=>EXAM_LABELS[e],[EXAM_LABELS[defaultExam]?defaultExam:'neet-pg']);discoverColleges();}
$('back').onclick=async()=>{version++;await flush();stopRead();renderSubjects();};
async function loadProf(col,key){await ensureProfs();const meta=await read(profDB,'bank_meta/'+col).catch(()=>null);const aliases=profAliases(key),match=aliases.find(k=>meta?.[k]);for(const k of [...new Set([match,...aliases].filter(Boolean))]){const bank=await read(profDB,'question_banks/'+col+'/'+k);if(bank)return normalizeProf(bank,col,key,k);}return [];}
async function loadSource(src,key){
 const cacheKey=user.uid+'|'+(profUser?.uid||'')+'|'+key+'|'+src;
 const old=cache.get(cacheKey);if(old&&Date.now()-old.at<60000)return old.list;
 let list;if(src.startsWith('prof:'))list=await loadProf(src.slice(5),key);
 else{const bank=await read(db,'question_banks/'+src+'/'+key);list=normalizePG(bank,src,key,curriculum?.[key]);}
 cache.set(cacheKey,{at:Date.now(),list});return list;
}
$('load').onclick=async()=>{
 if(!authorized||!subject)return;const v=++version,key=subject,uid=user.uid,sources=[...selected('colleges').map(c=>'prof:'+c),...selected('exams')];if(!sources.length){$('source-status').textContent='Choose at least one source.';return;}
 await flush();stopRead();$('load').disabled=true;$('source-status').textContent='Loading selected banks…';$('results').replaceChildren();
 try{
  if(!curriculum)curriculum=await fetch('combined-curriculum.json').then(r=>r.ok?r.json():{}).catch(()=>({}));
  const results=await mapLimit(sources,3,async src=>{try{return {src,list:await loadSource(src,key)};}catch(e){return {src,list:[],error:e.message};}});
  const [saved,bm,cross,overrides]=await Promise.all([read(db,'users/'+uid+'/combined_progress/'+key).catch(()=>null),read(db,'users/'+uid+'/bookmarks').catch(()=>null),read(db,'cross_links/'+key).catch(()=>null),read(db,'question_edits/'+key+'/overrides').catch(()=>null)]);
  if(!authorized||version!==v||auth.currentUser?.uid!==uid)return;
  progress=saved||{};bookmarks=bm||{};links=cross||{};const entries=Object.entries(overrides||{}).map(([id,edit])=>({id,edit}));
  questions=dedupeQuestions(results.flatMap(r=>r.list)).map(q=>{try{return q.source.startsWith('prof:')?q:{...q,...applyCorrection(q,correctionFor(q,q.source,entries))};}catch{return q;}});
  // Reuse existing MedPYQ solved records and compare against the current correct key.
  const pgSources=sources.filter(s=>!s.startsWith('prof:'));
  await mapLimit(pgSources,3,async src=>{try{const solved=await read(db,'users/'+uid+'/solved/'+src+'/'+key);if(version!==v||!authorized)return;for(const q of questions.filter(q=>q.source===src)){const item=solved?.[q.id];if(item?.ans)progress[q.key]={state:item.ans===q.ans_key?'correct':'wrong',ans:item.ans};}}catch{}});
  if(!authorized||version!==v)return;
  $('source-status').textContent=results.map(r=>sourceLabel(r.src)+': '+(r.error?'Unavailable / access denied':r.list.length+' questions')).join('\n');
  const values=k=>[...new Set(questions.flatMap(q=>q[k]||[]))].filter(Boolean).sort((a,b)=>String(a).localeCompare(String(b),undefined,{numeric:true}));
  checks($('units'),values('units'),v=>v);checks($('chapters'),values('chapters'),v=>v);checks($('batches'),values('batch'),v=>v);$('search').value='';$('status-filter').value='all';$('filters').hidden=false;applyFilters();
 }catch(err){if(version===v)$('source-status').textContent='Unable to load: '+err.message;}finally{if(version===v)$('load').disabled=false;}
};
function applyFilters(){index=0;filtered=filterQuestions(questions,{query:$('search').value,units:selected('units'),chapters:selected('chapters'),batches:selected('batches'),status:$('status-filter').value},progress);render();}
for(const x of ['units','chapters','batches','status-filter'])$(x).onchange=applyFilters;$('search').oninput=applyFilters;$('reset').onclick=()=>{$('search').value='';$('status-filter').value='all';for(const id of ['units','chapters','batches'])$(id).querySelectorAll('input').forEach(c=>c.checked=false);applyFilters();};
function mark(q,value){if(!authorized)return;progress[q.key]=value;pendingWrites['users/'+user.uid+'/combined_progress/'+subject+'/'+q.key]={...value,updatedAt:Date.now()};clearTimeout(flushTimer);flushTimer=setTimeout(flush,1200);if(!$('navigator').hidden)renderNav();}
async function flush(){clearTimeout(flushTimer);if(!authorized||!user||!Object.keys(pendingWrites).length)return;const p=pendingWrites;pendingWrites={};try{await update(ref(db),p);}catch{if(authorized)pendingWrites={...p,...pendingWrites};}}
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopRead();flush();}else if(authorized&&!$('workspace').hidden)observeRead();});
function observeRead(){stopRead();if(document.hidden||!authorized)return;observer=new IntersectionObserver(entries=>{for(const entry of entries){const q=questions.find(q=>q.key===entry.target.dataset.key);if(!q)continue;if(entry.isIntersecting&&!progress[q.key]){if(!timers.has(q.key))timers.set(q.key,setTimeout(()=>{timers.delete(q.key);if(authorized&&!document.hidden&&navigatorState(progress[q.key],2000,true)?.state==='read'&&!progress[q.key])mark(q,{state:'read'});},2000));}else{clearTimeout(timers.get(q.key));timers.delete(q.key);}}},{threshold:0.1});$('results').querySelectorAll('.question').forEach(n=>observer.observe(n));}
function renderNav(){const box=$('nav-list');box.replaceChildren();let groups={};filtered.forEach((q,i)=>(groups[q.source]||=[]).push([q,i]));for(const [src,rows] of Object.entries(groups)){box.append(el('strong',sourceLabel(src)+' · '+rows.length));const grid=el('div',null,'navgrid');for(const [q,i] of rows){const b=el('button',String(i+1),(progress[q.key]?.state||'')+(index===i?' current':''));b.title=q.id+' · '+sourceLabel(src);b.onclick=()=>{index=cardMode?i:Math.floor(i/pageSize)*pageSize;$('navigator').hidden=true;render();if(!cardMode)document.getElementById('question-'+i)?.scrollIntoView({block:'center'});};grid.append(b);}box.append(grid);}}
$('nav-open').onclick=()=>{$('navigator').hidden=false;renderNav();};$('nav-close').onclick=()=>{$('navigator').hidden=true;};$('mode').onclick=()=>{cardMode=!cardMode;index=cardMode?index:Math.floor(index/pageSize)*pageSize;$('mode').textContent=cardMode?'List view':'Card view';render();};
$('prev').onclick=()=>{index=Math.max(0,index-(cardMode?1:pageSize));render();window.scrollTo(0,0);};$('next').onclick=()=>{if(index+(cardMode?1:pageSize)<filtered.length){index+=cardMode?1:pageSize;render();window.scrollTo(0,0);}};
function card(q,i){
 const wrapper=el('article',null,'question');wrapper.id='question-'+i;wrapper.dataset.key=q.key;const row=el('div',null,'row');row.append(el('strong',q.id),el('span',sourceLabel(q.source),'tag '+(q.source.startsWith('prof:')?'prof':q.source)),el('span',q.batch||q.kind,'muted'));wrapper.append(row);
 const stem=el('div',null,'stem');rich(stem,q.stem,q.source);wrapper.append(stem);if(q.img){const image=el('div');const esc=String(q.img).replace(/&/g,'&amp;').replace(/"/g,'&quot;');rich(image,'<img src="'+esc+'">',q.source);wrapper.append(image);}
 const expl=el('div',null,'expl');expl.hidden=true;
 const opts=el('div');q.options.forEach((option,k)=>{const b=el('button',null,'option');const letter=String.fromCharCode(65+k);const label=el('strong',letter+'. ');const text=el('span');rich(text,option,q.source);b.append(label,text);const current=progress[q.key];if(current?.ans){b.disabled=true;if(letter===q.ans_key)b.classList.add('correct');if(current.ans===letter&&letter!==q.ans_key)b.classList.add('wrong');}b.onclick=async()=>{if(!authorized||!q.ans_key)return;const value={state:letter===q.ans_key?'correct':'wrong',ans:letter};mark(q,value);if(!q.source.startsWith('prof:')&&/^[A-Za-z0-9_-]+$/.test(q.id))try{await set(ref(db,'users/'+user.uid+'/solved/'+q.source+'/'+subject+'/'+q.id),{ans:letter,correct:letter===q.ans_key,timestamp:Date.now()});}catch{}render();};opts.append(b);});wrapper.append(opts);
 const controls=el('div',null,'row');const reveal=el('button',q.kind==='Theory'?'Show answer':'Show explanation','btn secondary');reveal.onclick=async()=>{if(!authorized)return;reveal.disabled=true;try{let answer=q.explanation||q.answer||'';if(q.source.startsWith('prof:')){await ensureProfs();if(!/^[A-Za-z0-9_-]+$/.test(q.id))throw Error('Unsupported ID');const remote=await read(profDB,'answers/'+q.source.slice(5)+'/'+q.matchedKey+'/'+q.id+'/text');answer=remote||answer;}else if(!q.source.startsWith('prof:')&&/^[A-Za-z0-9_-]+$/.test(q.id)){const override=await read(db,'question_edits/'+subject+'/overrides/'+q.id);if(override)answer=applyCorrection(q,override).explanation||answer;}if(!authorized)return;rich(expl,answer||'No explanation has been uploaded.',q.source);expl.hidden=false;}catch(e){expl.textContent='Answer unavailable. '+e.message;expl.hidden=false;}finally{reveal.disabled=false;}};controls.append(reveal);
 if(!q.source.startsWith('prof:')&&/^[A-Za-z0-9_-]+$/.test(q.id)){
 const save=el('button',bookmarks[q.id]?'Saved':'Save','btn secondary');save.onclick=async()=>{if(!authorized)return;save.disabled=true;try{const item=bookmarks[q.id]?null:{exam:q.source,subject,current_step:1,next_review_date:Date.now()+86400000};await set(ref(db,'users/'+user.uid+'/bookmarks/'+q.id),item);if(item)bookmarks[q.id]=item;else delete bookmarks[q.id];save.textContent=item?'Saved':'Save';}catch{save.textContent='Retry';}finally{save.disabled=false;}};controls.append(save);
 const original=el('a',admin?'Open original / edit':'Concept links & original');original.href='viewer.html?exam='+encodeURIComponent(q.source)+'&subject='+encodeURIComponent(subject)+'&qid='+encodeURIComponent(q.id);controls.append(original);
 }wrapper.append(controls,expl,el('p',q.chapters.join(' · '),'muted'));
 if(!q.source.startsWith('prof:')){
 const clusterMap=indexConcepts(links.clusters||{},links.node_topics||{}),slugs=clusterMap[q.id.toUpperCase()]||[];
 for(const slug of slugs){const cluster=links.clusters?.[slug];if(!cluster)continue;const related=el('details');related.append(el('summary',cluster.name||cluster.title||slug+' · linked questions'));const ids=new Set((cluster.qids||[]).map(id=>String(id).toUpperCase()));const matches=questions.filter(item=>!item.source.startsWith('prof:')&&item.key!==q.key&&ids.has(item.id.toUpperCase()));for(const item of matches){const a=el('a',sourceLabel(item.source)+' · '+item.id);a.href='viewer.html?exam='+encodeURIComponent(item.source)+'&subject='+encodeURIComponent(subject)+'&qid='+encodeURIComponent(item.id);const line=el('p');line.append(a);related.append(line);}if(!matches.length)related.append(el('p','Open original question to view its linked deck.','muted'));wrapper.append(related);}
 }
 return wrapper;
}
function render(){stopRead();const box=$('results');box.replaceChildren();const size=cardMode?1:pageSize;if(!filtered.length){box.append(el('div','No matching questions.','panel'));$('pager').hidden=true;return;}if(index>=filtered.length)index=0;for(let i=index;i<Math.min(index+size,filtered.length);i++)box.append(card(filtered[i],i));$('pager').hidden=false;$('counter').textContent=(index+1)+'–'+Math.min(index+size,filtered.length)+' of '+filtered.length;$('prev').disabled=index===0;$('next').disabled=index+size>=filtered.length;observeRead();}
