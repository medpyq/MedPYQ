import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {getAuth,onAuthStateChanged,signInWithCustomToken,signOut,setPersistence,inMemoryPersistence} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {getFunctions,httpsCallable} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-functions.js';
import {getDatabase,ref,get,set,update,onValue,runTransaction} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js';
import {isAdminUser,loadPlusGrant,plusEmailKey,hasPlusGrant,isSharedStudyAdmin} from './roles.mjs';
import {COLLEGES,EXAM_LABELS,SUBJECT_LABELS,profAliases,sourceLabel,normalizeProf,normalizePG,dedupeQuestions,filterQuestions,navigatorState} from './combined-study.mjs';
import {mapLimit} from './app-core.mjs';
import {applyCorrection,correctionFor,indexConcepts,planAnswerUpdate} from './question-sync.mjs';
import {snapshotCorrectionPatch} from './free-access.mjs';
import {nativeProgress,nativeRecord,profSubject} from './study-progress.mjs';
const medApp=initializeApp({apiKey:'AIzaSyAp8tKgVyc6PC-yt0Nv4nOOtH8B8jCaSYE',authDomain:'medpyq-elearning.firebaseapp.com',projectId:'medpyq-elearning',databaseURL:'https://medpyq-elearning-default-rtdb.firebaseio.com'});
const profApp=initializeApp({apiKey:'AIzaSyDvPdEhkK1VDkuAqIhlSXPL2MXxlv7Mo9c',authDomain:'mbbs-profs-prep48c.firebaseapp.com',projectId:'mbbs-profs-prep48c',databaseURL:'https://mbbs-profs-prep48c-default-rtdb.firebaseio.com'},'ProfsCombined');
const auth=getAuth(medApp),db=getDatabase(medApp),profAuth=getAuth(profApp),profDB=getDatabase(profApp);
const deckPage=document.body.classList.contains('deck-page');
const params=new URLSearchParams(location.search);
const readSelection=()=>({subject:params.get('subject'),sources:params.getAll('source'),units:params.getAll('unit'),chapters:params.getAll('chapter'),batches:params.getAll('batch'),status:params.get('status')||'all',query:params.get('q')||''});
const selectionURL=(selection)=>{const p=new URLSearchParams({subject:selection.subject,status:selection.status||'all',q:selection.query||''});for(const [name,values] of [['source',selection.sources],['unit',selection.units],['chapter',selection.chapters],['batch',selection.batches]])for(const v of values||[])p.append(name,v);return 'combined-qbank.html?'+p;};
const $=id=>document.getElementById(id),read=async (database,path)=>(await get(ref(database,path))).val();
let user=null,authorized=false,admin=false,grantStop=null,grantTimer,subject=null,cache=new Map(),questions=[],filtered=[],progress={},bookmarks={},links={},index=0,cardMode=true,version=0,observer=null,timers=new Map(),pendingWrites={},flushTimer,plusExpiry=0;
let linkedConsent=false,resume=null,resumeTimer=null;let profUser=null,profReady=false,bridgeExpiry=0,bridgeOwner=null,bridgePending=null;const openBridge=httpsCallable(getFunctions(medApp,"us-central1"),"openProfsBridge");const pageSize=20;const syncProfs=httpsCallable(getFunctions(medApp,"us-central1"),"syncProfsStudy");let profLinked=false;const profBank=q=>({college:q.source.slice(5),subject:profSubject(q.subject,q.matchedKey)});const progressPath=q=>"users/"+user.uid+"/solved/"+q.source+"/"+q.subject+"/"+q.id;
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
function rich(target,html,source){
 const raw=String(html||'');const markdown=source.startsWith('prof:')&&!/^\s*<(?:p|div|table|ul|ol|h[1-6]|section)\b/i.test(raw);const rendered=markdown&&window.marked?window.marked.parse(raw.replace(/\\\(/g,'(').replace(/\\\)/g,')')):raw;const parsed=new DOMParser().parseFromString(rendered,'text/html'),base=source.startsWith('prof:')?'https://mbbsprofsprep.github.io/MBBS-PROFS-PREP/':location.href;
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
function lock(message){document.body.classList.remove('deck-open');authorized=false;linkedConsent=false;resume=null;clearTimeout(resumeTimer);bridgeExpiry=0;bridgeOwner=null;profUser=null;signOut(profAuth).catch(()=>{});version++;stopRead();clearTimeout(grantTimer);grantStop?.();grantStop=null;cache.clear();questions=[];filtered=[];progress={};bookmarks={};links={};pendingWrites={};clearTimeout(flushTimer);$('results').replaceChildren();$('app').hidden=true;$('navigator').hidden=true;$('status').textContent=message;}
function scheduleExpiry(){clearTimeout(grantTimer);if(admin)return;grantTimer=setTimeout(()=>{if(Date.now()>=plusExpiry)lock('Plus access expired. Return to MedPYQ.');else scheduleExpiry();},Math.min(Math.max(0,plusExpiry-Date.now()+10),2147483647));}
onAuthStateChanged(auth,async u=>{
 lock('Checking Admin / Plus access…');user=u;if(!u){$('status').textContent='Sign in on MedPYQ first.';const a=el('a','Sign in to MedPYQ');a.href='index.html?combined=1';$('status').append(' ',a);return;}
 admin=isAdminUser(u);const grant=admin?null:await loadPlusGrant(u,key=>read(db,'plus_members/'+key));
 if(auth.currentUser?.uid!==u.uid)return;if(!admin&&!grant){lock('This area is reserved for Admin and Plus members.');return;}
 authorized=true;plusExpiry=grant?.expiresAt||0;$('role').textContent=admin?'Admin':'Plus';$('status').textContent='';$('app').hidden=false;
 try{const saved=await read(db,'users/'+u.uid+'/combined_progress');if(auth.currentUser?.uid!==u.uid||!authorized)return;linkedConsent=saved?.linkedProfs===true;resume=saved?.resume||null;}catch{}
 $('profs-connect').textContent=linkedConsent?'Study progress linked':'Link study progress';
 if(deckPage){const selection=readSelection();if(!SUBJECT_LABELS[selection.subject]||!selection.sources.length){location.replace('combined-study.html');return;}await openSubject(selection.subject);if(!authorized)return;checks($('colleges'),[...new Set([...collegeKeys,...selection.sources.filter(v=>v.startsWith('prof:')).map(v=>v.slice(5)).filter(v=>/^[a-z0-9_-]+$/.test(v))])],k=>sourceLabel('prof:'+k),selection.sources.map(v=>v.slice(5)));checks($('exams'),Object.keys(EXAM_LABELS),e=>EXAM_LABELS[e],selection.sources);await $('load').onclick();}
 else renderSubjects();
 if(!admin&&!isSharedStudyAdmin(u)){scheduleExpiry();grantStop=onValue(ref(db,'plus_members/'+plusEmailKey(u.email)),snap=>{if(!hasPlusGrant(u,snap.val()))lock('Plus access has expired or been revoked.');else{plusExpiry=snap.val().expiresAt;scheduleExpiry();}},()=>lock('Unable to verify Plus access.'));}
});
const profPersistence=setPersistence(profAuth,inMemoryPersistence).then(()=>{profReady=true;});await profPersistence;
async function ensureProfs(){
 if(!profReady)await profPersistence; if(!authorized||!profReady||!user)throw Error('MedPYQ Admin or Plus required');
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
$('profs-connect').onclick=async()=>{try{if(linkedConsent){if(confirm('Disconnect cross-platform study progress? Your saved records will not be deleted.')){await set(ref(db,'users/'+user.uid+'/combined_progress/linkedProfs'),false);linkedConsent=false;profLinked=false;$('profs-connect').textContent='Link study progress';return;}}else{if(!confirm('Allow MedPYQ and MBBS Profs Prep to share your study progress using your verified email?'))return;await set(ref(db,'users/'+user.uid+'/combined_progress/linkedProfs'),true);linkedConsent=true;$('profs-connect').textContent='Study progress linked';}await ensureProfs();if(subject)await discoverColleges();}catch{$('source-status').textContent='Profs Prep connection unavailable. MedPYQ sources remain available.';}};
function currentSelection(){return {subject,sources:[...selected('colleges').map(c=>'prof:'+c),...selected('exams')],units:selected('units'),chapters:selected('chapters'),batches:selected('batches'),status:$('status-filter').value,query:$('search').value};}
function saveResume(){if(!deckPage||!authorized||!filtered[index])return;clearTimeout(resumeTimer);const uid=user.uid,selection=currentSelection(),qid=filtered[index].key;resumeTimer=setTimeout(()=>{if(authorized&&user?.uid===uid)set(ref(db,'users/'+uid+'/combined_progress/resume'),{selection,qid,updatedAt:Date.now()}).catch(()=>{});},100);}
$('open-qbank').onclick=()=>{if(authorized&&filtered.length)location.href=selectionURL(currentSelection());};
$('resume-study').onclick=()=>{if(authorized&&resume?.selection)location.href=selectionURL(resume.selection);};
function renderSubjects(){ $('resume-study').hidden=!resume?.selection;document.body.classList.remove('deck-open');$('home').hidden=false;$('workspace').hidden=true;$('subjects').replaceChildren();for(const [key,label] of Object.entries(SUBJECT_LABELS)){const b=el('button',label,'subject');b.onclick=()=>openSubject(key);$('subjects').append(b);}}
let collegeKeys=[...COLLEGES];async function discoverColleges(){try{await ensureProfs();const meta=await read(profDB,'bank_meta');if(!authorized)return;const extra=Object.keys(meta||{}).filter(k=>/^[a-z0-9_-]+$/.test(k));collegeKeys=[...new Set([...COLLEGES,...extra])];const old=selected('colleges');checks($('colleges'),collegeKeys,k=>sourceLabel('prof:'+k),old);}catch{}}
let curriculum=null;
async function openSubject(key){if(!authorized)return;document.body.classList.remove('deck-open');$('source-panel').open=true;$('filters').classList.remove('show');$('sync-notice').hidden=true;version++;await flush();stopRead();subject=key;questions=[];filtered=[];progress={};links={};index=0;$('home').hidden=true;$('workspace').hidden=false;$('open-panel').hidden=true;$('subject-title').textContent=SUBJECT_LABELS[key];$('filters').hidden=true;$('results').replaceChildren();$('pager').hidden=true;$('source-status').textContent='Select colleges and exams, then load.';checks($('colleges'),collegeKeys,k=>sourceLabel('prof:'+k),['deoghar']);const defaultExam=(localStorage.getItem('selectedExam')||'neet-pg').toLowerCase();checks($('exams'),Object.keys(EXAM_LABELS),e=>EXAM_LABELS[e],[EXAM_LABELS[defaultExam]?defaultExam:'neet-pg']);discoverColleges();}
$('back').onclick=async()=>{if(deckPage){clearTimeout(resumeTimer);if(filtered[index]&&authorized)await set(ref(db,'users/'+user.uid+'/combined_progress/resume'),{selection:currentSelection(),qid:filtered[index].key,updatedAt:Date.now()}).catch(()=>{});location.href='combined-study.html';return;}version++;await flush();stopRead();renderSubjects();};
async function loadProf(col,key){await ensureProfs();const meta=await read(profDB,'bank_meta/'+col).catch(()=>null);const aliases=profAliases(key),match=aliases.find(k=>meta?.[k]);for(const k of [...new Set([match,...aliases].filter(Boolean))]){const bank=await read(profDB,'question_banks/'+col+'/'+k);if(bank)return normalizeProf(bank,col,key,k);}return [];}
async function loadSource(src,key){
 const cacheKey=user.uid+'|'+(profUser?.uid||'')+'|'+key+'|'+src;
 const old=cache.get(cacheKey);if(old&&Date.now()-old.at<60000)return old.list.map(q=>({...q}));
 let list;if(src.startsWith('prof:'))list=await loadProf(src.slice(5),key);
 else{const bank=await read(db,'question_banks/'+src+'/'+key);list=normalizePG(bank,src,key,curriculum?.[key]);}
 cache.set(cacheKey,{at:Date.now(),list});return list.map(q=>({...q}));
}
$('load').onclick=async()=>{
 if(!authorized||!subject)return;const v=++version,key=subject,uid=user.uid,sources=[...selected('colleges').map(c=>'prof:'+c),...selected('exams')];if(!sources.length){$('source-status').textContent='Choose at least one source.';return;}
 await flush();stopRead();$('load').disabled=true;$('source-status').textContent='Loading selected banks…';$('results').replaceChildren();
 try{
  if(!curriculum)curriculum=await fetch('combined-curriculum.json').then(r=>r.ok?r.json():{}).catch(()=>({}));
  const results=await mapLimit(sources,3,async src=>{try{return {src,list:await loadSource(src,key)};}catch(e){return {src,list:[],error:e.message};}});
  const [bm,cross,overrides]=await Promise.all([read(db,'users/'+uid+'/bookmarks').catch(()=>null),read(db,'cross_links/'+key).catch(()=>null),read(db,'question_edits/'+key+'/overrides').catch(()=>null)]);
  if(!authorized||version!==v||auth.currentUser?.uid!==uid)return;
  progress={};bookmarks=bm||{};links=cross||{};const entries=Object.entries(overrides||{}).map(([id,edit])=>({id,edit}));
  questions=dedupeQuestions(results.flatMap(r=>r.list)).map(q=>{try{return q.source.startsWith('prof:')?q:{...q,...applyCorrection(q,correctionFor(q,q.source,entries))};}catch{return q;}});
  // Reuse existing MedPYQ solved records and compare against the current correct key.
  const pgSources=sources.filter(s=>!s.startsWith('prof:'));
  await mapLimit(pgSources,3,async src=>{try{const solved=await read(db,'users/'+uid+'/solved/'+src+'/'+key);if(version!==v||!authorized)return;for(const q of questions.filter(q=>q.source===src)){const item=nativeProgress(solved?.[q.id],q.ans_key);if(item)progress[q.key]=item;}}catch{}});
  const profQuestions=questions.filter(q=>q.source.startsWith('prof:'));
  const banks=[...new Map(profQuestions.map(q=>{const b=profBank(q);return [b.college+'/'+b.subject,b]})).values()];
  profLinked=false;
  if(banks.length){
   await mapLimit(banks,3,async b=>{try{const edits=await read(profDB,'question_edits/'+b.college+'/'+b.subject+'/overrides');for(const q of profQuestions.filter(q=>{const x=profBank(q);return x.college===b.college&&x.subject===b.subject;})){const edit=edits?.[q.id.toUpperCase()];if(edit){if(edit.ans_key)q.ans_key=edit.ans_key;if(Array.isArray(edit.options))q.options=edit.options;if(typeof edit.explanation==='string')q.explanation=edit.explanation;}}}catch{}});
   try{if(!linkedConsent)throw Error('Link study progress first.');const {data}=await syncProfs({action:'read',banks});profLinked=data.linked===true;if(profLinked)for(const q of profQuestions){const b=profBank(q),item=nativeProgress(data.records?.[b.college+'/'+b.subject]?.[q.id],q.ans_key);if(item)progress[q.key]=item;}}catch(e){$('profs-connected').textContent='Profs progress sync unavailable: '+e.message;}
  }
  if(!authorized||version!==v)return;
  $('source-panel').open=false;$('sync-notice').hidden=!banks.length||profLinked;$('sync-notice').textContent='Profs progress is available after linking both verified accounts on the selection page.';
  if(deckPage&&results.some(r=>r.error)){$('sync-notice').hidden=false;$('sync-notice').textContent=results.filter(r=>r.error).map(r=>sourceLabel(r.src)+' unavailable').join(' · ');}
  $('source-status').textContent=results.map(r=>sourceLabel(r.src)+': '+(r.error?'Unavailable / access denied':r.list.length+' questions')).join('\n')+(banks.length&&!profLinked?'\nProfs progress: sign in to Profs Prep with the same verified email to enable synchronization.':'');
  const values=k=>[...new Set(questions.flatMap(q=>q[k]||[]))].filter(Boolean).sort((a,b)=>String(a).localeCompare(String(b),undefined,{numeric:true}));
  const selection=deckPage?readSelection():{};checks($('units'),values('units'),v=>v,selection.units);checks($('chapters'),values('chapters'),v=>v,selection.chapters);checks($('batches'),values('batch'),v=>v,selection.batches);$('search').value=selection.query||'';$('status-filter').value=selection.status||'all';$('filters').hidden=false;applyFilters();
 if(deckPage&&resume?.selection&&selectionURL(resume.selection)===selectionURL(currentSelection())){const pos=filtered.findIndex(q=>q.key===resume.qid);if(pos>=0){index=pos;render();}}
 }catch(err){if(version===v)$('source-status').textContent='Unable to load: '+err.message;}finally{if(version===v)$('load').disabled=false;}
};
function applyFilters(){index=0;filtered=filterQuestions(questions,{query:$('search').value,units:selected('units'),chapters:selected('chapters'),batches:selected('batches'),status:$('status-filter').value},progress);render();}
for(const x of ['units','chapters','batches','status-filter'])$(x).onchange=applyFilters;$('search').oninput=applyFilters;$('reset').onclick=()=>{$('search').value='';$('status-filter').value='all';for(const id of ['units','chapters','batches'])$(id).querySelectorAll('input').forEach(c=>c.checked=false);applyFilters();};
async function mark(q,value){
 if(!authorized||!user)return false;
 const previous=progress[q.key],owner=user.uid;
 try{
  if(q.source.startsWith('prof:')){
   if(!profLinked)throw Error('Use the same verified email in both apps to save Profs progress.');
   const {data}=await syncProfs({action:'mark',...profBank(q),id:q.id,value});
   if(!data.linked)throw Error('Profs account not linked.');
  }else {
   const target=ref(db,progressPath(q)),record=nativeRecord(value);
   if(value?.state==='read'||value?.state==='left'){const tx=await runTransaction(target,old=>old?.ans||['correct','wrong'].includes(old?.state)||value.state==='read'&&old?old:record);value=nativeProgress(tx.snapshot.val(),q.ans_key);}
   else await set(target,record);
  }
  if(!authorized||user.uid!==owner)return false;
  if(value)progress[q.key]=value;else delete progress[q.key];
  if(!$('navigator').hidden)renderNav();return true;
 }catch(e){$('source-status').textContent='Progress not saved: '+e.message; $('sync-notice').hidden=false;$('sync-notice').textContent='Progress not saved: '+e.message;if(value?.state!=='read')alert('Progress not saved: '+e.message);return false;}
}
async function flush(){}
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopRead();flush();}else if(authorized&&!$('workspace').hidden)observeRead();});
function observeRead(){stopRead();if(document.hidden||!authorized)return;observer=new IntersectionObserver(entries=>{for(const entry of entries){const q=questions.find(q=>q.key===entry.target.dataset.key);if(!q)continue;if(entry.isIntersecting&&!progress[q.key]){if(!timers.has(q.key))timers.set(q.key,setTimeout(()=>{timers.delete(q.key);if(authorized&&!document.hidden&&navigatorState(progress[q.key],2000,true)?.state==='read'&&!progress[q.key]&&(!q.source.startsWith('prof:')||profLinked))mark(q,{state:'read'});},2000));}else{clearTimeout(timers.get(q.key));timers.delete(q.key);}}},{threshold:0.1});$('results').querySelectorAll('.question').forEach(n=>observer.observe(n));}
function renderNav(){const box=$('nav-list');box.replaceChildren();let groups={};filtered.forEach((q,i)=>(groups[q.source]||=[]).push([q,i]));for(const [src,rows] of Object.entries(groups)){box.append(el('strong',sourceLabel(src)+' · '+rows.length));const grid=el('div',null,'ud-nav-grid');for(const [q,i] of rows){const b=el('button',String(i+1),'ud-nav-item '+(progress[q.key]?.state?'status-'+progress[q.key].state:'')+(index===i?' active':''));b.title=q.id+' · '+sourceLabel(src);b.onclick=()=>{index=cardMode?i:Math.floor(i/pageSize)*pageSize;$('navigator').hidden=true;render();if(!cardMode)document.getElementById('question-'+i)?.scrollIntoView({block:'center'});};grid.append(b);}box.append(grid);}}
$('sources-toggle').onclick=()=>{$('source-panel').open=!$('source-panel').open;};$('filters-toggle').onclick=()=>{$('filters').classList.toggle('show');};
$('nav-open').onclick=()=>{$('navigator').hidden=false;renderNav();};$('nav-close').onclick=()=>{$('navigator').hidden=true;};$('mode').onclick=()=>{cardMode=!cardMode;index=cardMode?index:Math.floor(index/pageSize)*pageSize;$('mode').textContent=cardMode?'List view':'Card view';render();};
$('prev').onclick=()=>{index=Math.max(0,index-(cardMode?1:pageSize));render();window.scrollTo(0,0);};$('next').onclick=async()=>{const q=filtered[index];if(cardMode&&q&&!progress[q.key]?.ans&&!['correct','wrong','left'].includes(progress[q.key]?.state)&&(!q.source.startsWith('prof:')||profLinked))await mark(q,{state:'left'});if(index+(cardMode?1:pageSize)<filtered.length){index+=cardMode?1:pageSize;render();window.scrollTo(0,0);}};
function card(q,i){
 const wrapper=el('article',null,'question ud-card');wrapper.id='question-'+i;wrapper.dataset.key=q.key;const row=el('div',null,'ud-card-top');row.append(el('strong','Q. '+(i+1),'ud-label'),el('span',sourceLabel(q.source),'ud-label'));wrapper.append(row);
 const stem=el('div',null,'ud-stem');rich(stem,q.stem,q.source);wrapper.append(stem);if(q.img){const image=el('div');const esc=String(q.img).replace(/&/g,'&amp;').replace(/"/g,'&quot;');rich(image,'<img src="'+esc+'">',q.source);image.querySelector('img')?.classList.add('ud-img');wrapper.append(image);}
 const expl=el('div',null,'ud-explanation');expl.hidden=true;if(progress[q.key]?.ans){rich(expl,q.explanation||q.answer||'No explanation has been uploaded.',q.source);expl.hidden=false;}
 const opts=el('div');q.options.forEach((option,k)=>{const b=el('button',null,'ud-option');const letter=String.fromCharCode(65+k);const label=el('strong',letter,'opt-char');const text=el('span');rich(text,option,q.source);b.append(label,text);const current=progress[q.key];if(current?.ans){b.disabled=true;if(letter===q.ans_key)b.classList.add('correct');if(current.ans===letter&&letter!==q.ans_key)b.classList.add('wrong');}b.onclick=async()=>{if(!authorized||!q.ans_key)return;b.disabled=true;const value={state:letter===q.ans_key?'correct':'wrong',ans:letter};if(await mark(q,value)){render();}else b.disabled=false;};opts.append(b);});wrapper.append(opts);
 const controls=el('div',null,'row');const reveal=el('button',q.kind==='Theory'?'Show answer':'Show explanation','btn secondary');reveal.onclick=async()=>{if(!authorized)return;reveal.disabled=true;try{let answer=q.explanation||q.answer||'';if(q.source.startsWith('prof:')){await ensureProfs();if(!/^[A-Za-z0-9_-]+$/.test(q.id))throw Error('Unsupported ID');const b=profBank(q);const remote=await read(profDB,'answers/'+b.college+'/'+b.subject+'/'+q.id+'/text');answer=remote||answer;if(!remote&&b.subject!==q.matchedKey)answer=(await read(profDB,'answers/'+b.college+'/'+q.matchedKey+'/'+q.id+'/text'))||answer;}else if(!q.source.startsWith('prof:')&&/^[A-Za-z0-9_-]+$/.test(q.id)){const override=await read(db,'question_edits/'+subject+'/overrides/'+q.id);if(override)answer=applyCorrection(q,override).explanation||answer;}if(!authorized)return;rich(expl,answer||'No explanation has been uploaded.',q.source);expl.hidden=false;}catch(e){expl.textContent='Answer unavailable. '+e.message;expl.hidden=false;}finally{reveal.disabled=false;}};controls.append(reveal);
 const left=el('button','Leave','btn secondary');left.onclick=async()=>{if(!progress[q.key]?.ans&&await mark(q,{state:'left'}))render();};controls.append(left);
 if(q.kind==='Theory'){for(const [state,label] of [['correct','Correct'],['wrong','Incorrect']]){const b=el('button',label,'btn secondary');b.onclick=async()=>{if(await mark(q,{state}))render();};controls.append(b);}}
 if(progress[q.key]){const reset=el('button','Reset','btn secondary');reset.onclick=async()=>{if(await mark(q,null))render();};controls.append(reset);}
 if(admin){const button=el('button','Edit answer','btn secondary');button.onclick=()=>editAnswer(q,wrapper);controls.append(button);}

 if(!q.source.startsWith('prof:')&&/^[A-Za-z0-9_-]+$/.test(q.id)){
 const save=el('button',bookmarks[q.id]?'Saved':'Save','btn secondary');save.onclick=async()=>{if(!authorized)return;save.disabled=true;try{const item=bookmarks[q.id]?null:{exam:q.source,subject,current_step:1,next_review_date:Date.now()+86400000};await set(ref(db,'users/'+user.uid+'/bookmarks/'+q.id),item);if(item)bookmarks[q.id]=item;else delete bookmarks[q.id];save.textContent=item?'Saved':'Save';}catch{save.textContent='Retry';}finally{save.disabled=false;}};controls.append(save);
 const original=el('a',admin?'Open original / edit':'Concept links & original');original.href='viewer.html?exam='+encodeURIComponent(q.source)+'&subject='+encodeURIComponent(subject)+'&qid='+encodeURIComponent(q.id);controls.append(original);
 }const tags=el('div',null,'row');tags.append(el('span',q.id,'ud-label'),...q.chapters.map(c=>el('span',c,'ud-label')),el('span',q.batch||q.kind,'ud-label'));wrapper.append(tags,controls,expl);
 if(!q.source.startsWith('prof:')){
 const clusterMap=indexConcepts(links.clusters||{},links.node_topics||{}),slugs=clusterMap[q.id.toUpperCase()]||[];
 for(const slug of slugs){const cluster=links.clusters?.[slug];if(!cluster)continue;const related=el('details');related.append(el('summary',cluster.name||cluster.title||slug+' · linked questions'));const ids=new Set((cluster.qids||[]).map(id=>String(id).toUpperCase()));const matches=questions.filter(item=>!item.source.startsWith('prof:')&&item.key!==q.key&&ids.has(item.id.toUpperCase()));for(const item of matches){const a=el('a',sourceLabel(item.source)+' · '+item.id);a.href='viewer.html?exam='+encodeURIComponent(item.source)+'&subject='+encodeURIComponent(subject)+'&qid='+encodeURIComponent(item.id);const line=el('p');line.append(a);related.append(line);}if(!matches.length)related.append(el('p','Open original question to view its linked deck.','muted'));wrapper.append(related);}
 }
 return wrapper;
}
async function editAnswer(q,wrapper){
 if(!authorized||!admin||!isAdminUser(auth.currentUser))return;
 if(wrapper.querySelector('.combined-editor'))return;
 const panel=el('div',null,'combined-editor');const choice=el('select');
 q.options.forEach((o,i)=>{const v=String.fromCharCode(65+i);const opt=el('option',v+' · '+o);opt.value=v;choice.append(opt);});choice.value=q.ans_key||'A';if(q.kind==='MCQ')panel.append(choice);
 const area=el('textarea');area.value=q.explanation||q.answer||'';panel.append(area);
 const save=el('button','Save everywhere','btn'),cancel=el('button','Cancel','btn secondary');panel.append(save,cancel);wrapper.append(panel);cancel.onclick=()=>panel.remove();
 if(q.source.startsWith('prof:')){try{const b=profBank(q);area.value=(await read(profDB,'answers/'+b.college+'/'+b.subject+'/'+q.id+'/text'))||area.value;}catch{}}
 save.onclick=async()=>{if(!admin||!isAdminUser(auth.currentUser))return;save.disabled=true;try{
  const explanation=area.value,key=choice.value;
  if(q.source.startsWith('prof:'))await syncProfs({action:'edit',...profBank(q),matchedKey:q.matchedKey,id:q.id,ans:key,explanation});
  else {const [bank,daily,demo]=await Promise.all([read(db,'question_banks/'+q.source),read(db,'public_qotd/'+q.source),read(db,'demo_papers/'+q.source)]);if(!isAdminUser(auth.currentUser))throw Error('Admin session changed');const result=planAnswerUpdate(bank,q,q.source,key,explanation,q.subject);Object.assign(result.patch,snapshotCorrectionPatch(q.source,q,{ans_key:key,explanation,optionText:q.options[key.charCodeAt(0)-65]},daily,demo));await update(ref(db),result.patch);}
  q.explanation=explanation;if(q.kind==='MCQ')q.ans_key=key;const now=progress[q.key];if(now?.ans)now.state=now.ans===key?'correct':'wrong';cache.clear();render();
 }catch(e){alert('Correction was not saved: '+e.message);save.disabled=false;}};
}
function render(){if(!deckPage){$('open-panel').hidden=false;$('selection-count').textContent=filtered.length+' matching questions';$('open-qbank').disabled=!filtered.length;return;}document.body.classList.toggle('deck-open',cardMode&&questions.length>0);$('sources-toggle').hidden=!questions.length;$('filters-toggle').hidden=!questions.length;stopRead();const box=$('results');box.replaceChildren();const size=cardMode?1:pageSize;if(!filtered.length){box.append(el('div','No matching questions.','panel'));$('pager').hidden=true;return;}if(index>=filtered.length)index=0;for(let i=index;i<Math.min(index+size,filtered.length);i++)box.append(card(filtered[i],i));$('pager').hidden=false;$('counter').textContent=(index+1)+'–'+Math.min(index+size,filtered.length)+' of '+filtered.length;$('prev').disabled=index===0;$('next').disabled=index+size>=filtered.length;if(cardMode)$('results').scrollTop=0;observeRead();saveResume();}
