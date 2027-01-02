import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {getFunctions,httpsCallable} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-functions.js';
import {SUBJECT_LABELS} from './combined-study.mjs';
import {getDatabase,ref,get} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js';
import {chapterIndex,blueprint,relevantHistory,makePrompt,compareBlueprint} from './combined-tests-prompt.mjs';
const app=initializeApp({apiKey:'AIzaSyAp8tKgVyc6PC-yt0Nv4nOOtH8B8jCaSYE',authDomain:'medpyq-elearning.firebaseapp.com',projectId:'medpyq-elearning',databaseURL:'https://medpyq-elearning-default-rtdb.firebaseio.com'}),auth=getAuth(app),call=httpsCallable(getFunctions(app,'us-central1'),'combinedTestApi',{timeout:45000});
const $=id=>document.getElementById(id),el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,fn,cls='secondary')=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b;};
const fmt=ms=>new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(ms)+' IST';
const labels={'upcoming':'Upcoming','active':'Active','in-progress':'In progress','completed':'Completed','ended':'Review available','missed':'Missed'};
const reasons={'concept-gap':'Conceptual gap','recall-gap':'Recall failure','misread':'Misread question','option-confusion':'Confusion between options','careless':'Careless mistake','changed-answer':'Changed answer','time-pressure':'Time pressure','other':'Other'};
let epoch=0,admin=false,tests=[],subject='all',offset=0,current=null,index=0,view='home',busy=false,serial=Promise.resolve(),reschedule=null,shownAt=0,seconds={},failedSaves=new Map(),timer=null,lastStatuses='';
function notice(text='',error=false){$('notice').textContent=text;$('notice').hidden=!text;$('notice').className='notice'+(error?' error':'');}
function show(name){view=name;for(const n of ['home','admin','exam','results'])$(n).hidden=n!==name;}
async function api(action,data={}){const e=epoch,u=auth.currentUser?.uid;if(!u)throw Error('Sign in first.');const t=Date.now();let r;try{r=(await call({action,...data})).data;}catch(err){if(epoch===e&&/permission-denied|unauthenticated/.test(err.code||'')){current=null;tests=[];admin=false;$('app').hidden=true;}throw err;}if(e!==epoch||auth.currentUser?.uid!==u)throw Error('Session changed.');if(Number.isFinite(r.serverNow))offset=r.serverNow-(t+Date.now())/2;return r;}
const now=()=>Date.now()+offset;
function state(t){const m=t.meta,a=t.attempt,n=now();return a?.submittedAt?'completed':a?n>=a.deadline?'ended':'in-progress':n<m.startAt?'upcoming':n+m.durationMinutes*60000>m.endAt?'missed':'active';}
async function run(fn){if(busy)return;busy=true;notice();try{await fn();}catch(e){notice(e.message||'Request failed. Try again.',true);}finally{busy=false;}}
function renderSubjects(){const host=$('subjects');host.replaceChildren();for(const [id,name] of [['all','All subjects'],...Object.entries(SUBJECT_LABELS)])host.append(button(name,()=>{subject=id;renderSubjects();renderTests();},'subject'+(subject===id?' selected':'')));}
function card(t,compact=false){const m=t.meta,s=state(t),box=el('article',undefined,'test-card'),top=el('div',undefined,'row between');top.append(el('span',m.subjects.map(x=>SUBJECT_LABELS[x]).join(' · '),'muted'),el('span',labels[s],'badge '+s));box.append(top,el('h3',m.title),el('p',fmt(m.startAt)+' · '+m.count+' MCQs · '+m.durationMinutes+' min','muted'));
 const d=el('details');d.append(el('summary','View syllabus'));const ul=el('ul');for(const topic of m.topics)ul.append(el('li',topic));d.append(ul,el('p','Closes '+fmt(m.endAt),'muted'));box.append(d);
 const actions=el('div',undefined,'actions');
 if(s==='upcoming'){const b=button('Available at scheduled time',()=>{});b.disabled=true;actions.append(b);}
 else if(s==='missed'){actions.append(el('p','Availability window closed.','muted'));if(admin)actions.append(button('Reschedule a copy',()=>openReschedule(t)));}
 else{const txt={active:'Start test','in-progress':'Resume test',completed:'View analysis',ended:'Review & finalise'}[s];actions.append(button(txt,()=>run(()=>openTest(t,s)),''));}
 if(t.attempt?.result){const r=t.attempt.result;box.append(el('p','Score: '+r.score+' / '+r.maxScore+' · Accuracy: '+(r.accuracy===null?'—':r.accuracy+'%')));}
 box.append(actions);return box;
}
function renderTests(){
 const status=$('filter').value,subset=tests.filter(t=>(subject==='all'||t.meta.subjects.includes(subject))&&(status==='all'||state(t)===status)),n=$('next');n.replaceChildren();
 const upcoming=tests.filter(t=>state(t)==='upcoming').slice(0,3);if(upcoming.length){n.append(el('h2','Upcoming tests'));for(const t of upcoming)n.append(card(t,true));}
 const host=$('tests');host.replaceChildren();if(!subset.length)host.append(el('p','No tests match this selection.','muted'));for(const t of subset)host.append(card(t));
 const history=$('history'),done=tests.filter(t=>t.attempt?.result&&(subject==='all'||t.meta.subjects.includes(subject))).sort((a,b)=>a.attempt.submittedAt-b.attempt.submittedAt);history.hidden=!done.length;history.replaceChildren(el('h2','Performance history'));
 for(const t of done){const r=t.attempt.result;const row=el('div',undefined,'row between');row.append(el('span',t.meta.title),el('strong',(r.accuracy===null?'—':r.accuracy+'%')+' · '+r.score+'/'+r.maxScore));history.append(row,el('p',fmt(t.attempt.submittedAt),'muted'));}
 lastStatuses=tests.map(state).join(',');
}
async function refresh(){const r=await api('list');admin=r.admin;tests=r.tests;$('role').textContent=admin?'Admin':'Plus';$('admin-open').hidden=!admin;$('app').hidden=false;show('home');renderSubjects();renderTests();}
$('refresh').onclick=()=>run(refresh);$('filter').onchange=renderTests;
onAuthStateChanged(auth,async u=>{epoch++;current=null;busy=false;serial=Promise.resolve();$('app').hidden=true;admin=false;tests=[];notice('Checking Combined Study access…');if(!u){notice('Sign in to MedPYQ first.',true);return;}const e=epoch;try{await refresh();if(e===epoch)notice();}catch(err){if(e===epoch)notice(err.message||'Unable to verify access.',true);}});
function resetAdmin(){reschedule=null;resetPrompt();$('prompt-studio').hidden=false;for(const id of ['test-id','title','topics','start','end','json'])$(id).value='';$('rights').checked=false;$('preview-out').replaceChildren();$('publish').textContent='Schedule test';$('json').disabled=false;$('file').disabled=false;for(const opt of $('admin-subjects').options)opt.selected=false;}
for(const [id,name] of Object.entries(SUBJECT_LABELS)){const o=el('option',name);o.value=id;$('admin-subjects').append(o);}
$('admin-open').onclick=()=>{resetAdmin();show('admin');notice();};
$('admin-back').onclick=()=>{show('home');notice();};
function openReschedule(t){resetAdmin();reschedule=t.meta.id;$('prompt-studio').hidden=true;const m=t.meta;$('test-id').value=m.id+'-retry-'+Date.now().toString(36);$('title').value=m.title;$('topics').value=m.topics.join('\n');for(const o of $('admin-subjects').options)o.selected=m.subjects.includes(o.value);$('duration').value=m.durationMinutes;$('correct').value=m.marking.correct;$('incorrect').value=m.marking.incorrect;$('unattempted').value=m.marking.unattempted;$('json').disabled=true;$('file').disabled=true;$('preview-out').textContent='Questions will be copied from '+m.title+'; only the new title, ID and schedule are used.';$('publish').textContent='Schedule copy';show('admin');}
function ist(v){return v?v+(v.length===16?':00':'')+'+05:30':'';}

// Prompt building is local and admin-only. Source JSON is attached manually in the user's chosen AI.
let catalog=[],selectedChapters=new Set(),allocations={},lastPlan=null,loadGeneration=0;
function resetPrompt(){loadGeneration++;$('prompt-load').disabled=false;catalog=[];selectedChapters=new Set();allocations={};lastPlan=null;for(const id of ['prompt-search','prompt-focus','prompt-output','prompt-status'])$(id).value!==undefined?$(id).value='':$(id).textContent='';$('prompt-count').value=50;$('prompt-images').value=7;$('prompt-history').checked=false;$('prompt-all').checked=false;$('prompt-chapters').replaceChildren();$('prompt-plan').replaceChildren();$('prompt-total').textContent='';$('prompt-catalog-status').textContent='Select subjects above and load the chapter index.';}
const chosenSubjects=()=>[...$('admin-subjects').selectedOptions].map(o=>o.value);
const selectedRows=()=>catalog.flatMap(s=>s.chapters).filter(r=>selectedChapters.has(r.chapterId)&&chosenSubjects().includes(r.subject));
function renderPromptChapters(){
 const subjects=chosenSubjects(),query=$('prompt-search').value.trim().toLowerCase(),host=$('prompt-chapters');host.replaceChildren();
 for(const subject of catalog.filter(s=>subjects.includes(s.subject))){const rows=subject.chapters.filter(r=>[r.chapter,r.unit,subject.name].join(' ').toLowerCase().includes(query));if(!rows.length)continue;host.append(el('h3',subject.index+'. '+subject.name));
 for(const r of rows){const l=el('label'),c=el('input');c.type='checkbox';c.checked=selectedChapters.has(r.chapterId);c.onchange=()=>{if(c.checked)selectedChapters.add(r.chapterId);else selectedChapters.delete(r.chapterId);allocations={};lastPlan=null;renderPromptPlan();};const text=el('span');text.append(el('strong',r.index+'. '+r.chapter),el('small',r.unit));l.append(c,text);host.append(l);}}
 if(!host.children.length)host.append(el('p',catalog.length?'No matching chapters in selected subjects.':'Load the chapter index first.','muted'));
}
function renderPromptPlan(){
 const host=$('prompt-plan');host.replaceChildren();const rows=selectedRows();if(!rows.length){$('prompt-total').textContent='Choose at least one chapter.';return;}
 try{const plan=blueprint(rows,Number($('prompt-count').value));if(!Object.keys(allocations).length)allocations=Object.fromEntries(plan.map(r=>[r.chapterId,r.count]));
 for(const r of plan){const line=el('div',undefined,'prompt-plan-row'),l=el('label',r.topic),input=el('input');input.type='number';input.min=1;input.max=300;input.value=allocations[r.chapterId]??r.count;input.setAttribute('aria-label','Questions for '+r.topic);input.oninput=()=>{allocations[r.chapterId]=Number(input.value);lastPlan=null;updateAllocationTotal();};line.append(l,input);host.append(line);}updateAllocationTotal();
 }catch(e){$('prompt-total').textContent=e.message;}
}
function updateAllocationTotal(){const count=selectedRows().reduce((sum,r)=>sum+(Number(allocations[r.chapterId])||0),0);$('prompt-total').textContent=count+' / '+$('prompt-count').value+' allocated · '+selectedRows().length+' chapters';}
async function loadPromptCatalog(){
 if(!admin||view!=='admin'||reschedule)return;const token=++loadGeneration,e=epoch,uid=auth.currentUser?.uid;if(!uid)return;
 $('prompt-catalog-status').textContent='Loading the Combined Study curriculum…';$('prompt-load').disabled=true;
 try{const readJson=async p=>{const r=await fetch(p,{cache:'no-store'});if(!r.ok)throw Error('Could not load '+p);return r.json();};
 const [pg,prof]=await Promise.all([readJson('./combined-curriculum.json'),readJson('./profs-curriculum.json')]);const overrides={},failed=[];
 await Promise.all(Object.keys(SUBJECT_LABELS).map(async subject=>{try{overrides[subject]=(await get(ref(getDatabase(app),'cross_links/'+subject+'/unified_curriculum'))).val()||{};}catch{failed.push(subject);}}));
 if(token!==loadGeneration||e!==epoch||auth.currentUser?.uid!==uid||!admin)return;
 catalog=chapterIndex(SUBJECT_LABELS,pg,prof,overrides);selectedChapters=new Set([...selectedChapters].filter(id=>catalog.some(s=>s.chapters.some(r=>r.chapterId===id))));allocations={};lastPlan=null;renderPromptChapters();renderPromptPlan();
 $('prompt-catalog-status').textContent=catalog.length+' subjects · '+catalog.reduce((n,s)=>n+s.chapters.length,0)+' indexed chapters.'+(failed.length?' '+failed.length+' shared mapping(s) unavailable; using shipped curriculum for those subjects.':' Includes current shared curriculum mappings.');
 }catch(err){if(token===loadGeneration&&e===epoch)$('prompt-catalog-status').textContent=err.message;}finally{if(token===loadGeneration)$('prompt-load').disabled=false;}
}
$('prompt-load').onclick=loadPromptCatalog;
$('admin-subjects').addEventListener('change',()=>{for(const row of catalog.flatMap(s=>s.chapters))if(!chosenSubjects().includes(row.subject))selectedChapters.delete(row.chapterId);allocations={};lastPlan=null;renderPromptChapters();renderPromptPlan();});
$('prompt-search').oninput=renderPromptChapters;
$('prompt-count').onchange=()=>{allocations={};lastPlan=null;renderPromptPlan();};
$('prompt-balance').onclick=()=>{allocations={};lastPlan=null;renderPromptPlan();};
function buildTestPrompt(){
 if(!admin||view!=='admin'||reschedule)throw Error('Open Admin Test Studio first.');
 if(!catalog.length)throw Error('Load the chapter index first.');
 const total=Number($('prompt-count').value),rows=blueprint(selectedRows(),total,allocations),images=Number($('prompt-images').value);
 const settings={testId:$('test-id').value.trim(),title:$('title').value.trim(),startAt:ist($('start').value),endAt:ist($('end').value),durationMinutes:Number($('duration').value),marking:{correct:Number($('correct').value),incorrect:Number($('incorrect').value),unattempted:Number($('unattempted').value)},totalQuestions:total};
 if(settings.testId&&!/^[A-Za-z0-9_-]{1,80}$/.test(settings.testId))throw Error('Test ID must be 1–80 letters, numbers, underscores or hyphens.');
 if(settings.startAt&&settings.endAt&&Date.parse(settings.endAt)-Date.parse(settings.startAt)<settings.durationMinutes*60000)throw Error('Availability window must fit full test duration.');
 if(rows.some(r=>!chosenSubjects().includes(r.subject))||chosenSubjects().some(s=>!rows.some(r=>r.subject===s)))throw Error('Choose at least one chapter for every selected subject.');
 const text=makePrompt({index:catalog,rows,settings,images,focus:$('prompt-focus').value,history:$('prompt-history').checked?relevantHistory(tests,rows):[],includeAll:$('prompt-all').checked});
 $('topics').value=rows.map(r=>r.topic).join('\n');$('prompt-output').value=text;lastPlan={rows,images};return text;
}
$('prompt-copy').onclick=()=>run(async()=>{const text=buildTestPrompt();try{await navigator.clipboard.writeText(text);$('prompt-status').textContent='Prompt copied. Attach your exported PYQ JSON and paste into your AI.';}catch{$('prompt-output').closest('details').open=true;$('prompt-output').focus();$('prompt-output').select();$('prompt-status').textContent='Clipboard unavailable. Select and copy the prompt manually.';}});
$('prompt-download').onclick=()=>run(async()=>{const text=buildTestPrompt(),url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'})),a=el('a');a.href=url;a.download='medpyq-test-generation-prompt.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('prompt-status').textContent='Prompt download requested.';});

function localDate(x){if(!x)return '';const ms=typeof x==='number'?x:Date.parse(x);return Number.isFinite(ms)?new Date(ms+19800000).toISOString().slice(0,16):'';}
function loadMetadata(raw){if(!raw||Array.isArray(raw))return;for(const [id,key] of [['test-id','testId'],['title','title'],['duration','durationMinutes']])if(raw[key]!==undefined&&raw[key]!=='')$(id).value=raw[key];if(raw.topics) $('topics').value=raw.topics.join('\n');if(raw.subjects||raw.subject){const subjects=raw.subjects||[raw.subject];for(const o of $('admin-subjects').options)o.selected=subjects.includes(o.value);}if(raw.startAt)$('start').value=localDate(raw.startAt);if(raw.endAt)$('end').value=localDate(raw.endAt);for(const k of ['correct','incorrect','unattempted'])if(raw.marking?.[k]!==undefined)$(k).value=raw.marking[k];}
$('file').onchange=()=>run(async()=>{const f=$('file').files[0];if(!f)return;if(f.size>1600000)throw Error('JSON is too large (maximum 1.5 MB).');const raw=JSON.parse(await f.text());loadMetadata(raw);$('json').value=JSON.stringify(raw,null,2);previewImport();});
function assemble(){const raw=JSON.parse($('json').value);const questions=Array.isArray(raw)?raw:raw.questions;if(!Array.isArray(questions)||!questions.length||questions.length>300)throw Error('Upload 1–300 questions.');return {testId:$('test-id').value.trim(),title:$('title').value.trim(),subjects:[...$('admin-subjects').selectedOptions].map(o=>o.value),topics:$('topics').value.split('\n').map(s=>s.trim()).filter(Boolean),startAt:ist($('start').value),endAt:ist($('end').value),durationMinutes:Number($('duration').value),marking:{correct:Number($('correct').value),incorrect:Number($('incorrect').value),unattempted:Number($('unattempted').value)},totalQuestions:questions.length,questions};}
function importBlueprint(raw){if(lastPlan)return lastPlan;if(raw&&Array.isArray(raw.generationPlan)&&raw.generationPlan.length>0&&raw.generationPlan.length<=100&&raw.generationPlan.every(r=>r&&typeof r.subject==='string'&&typeof r.topic==='string'&&Number.isInteger(r.count)&&r.count>0))return {rows:raw.generationPlan,images:Number.isInteger(raw.imageTarget)?raw.imageTarget:0};return null;}
function previewImport(){const test=assemble(),out=$('preview-out');out.replaceChildren(el('h3',test.questions.length+' questions'),el('p','Server validates all fields and syllabus when scheduled.','muted'));const raw=JSON.parse($('json').value);const expected=importBlueprint(raw);if(expected){const check=compareBlueprint(test.questions,expected.rows,expected.images);out.append(el('p','Blueprint check · '+check.images+' HTTPS image URLs (not verified)','muted'));if(check.warnings.length)for(const warning of check.warnings)out.append(el('p',warning,'error'));else out.append(el('p','Question allocations match the blueprint.','muted'));}if(Array.isArray(raw.generationNotes))for(const note of raw.generationNotes.slice(0,30))out.append(el('p','Generation note: '+String(note).slice(0,1000),'muted'));for(const q of test.questions.slice(0,12)){if(!q||typeof q!=='object')throw Error('Invalid question record.');out.append(el('p',String(q.id||'Missing ID')+' · '+String(q.subject||'Missing subject')+' · '+String(q.topic||'Missing topic')),el('p',String(q.stem||'Missing stem'),'muted'));}}
$('preview').onclick=()=>run(async()=>previewImport());
function download(name,data){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('template').onclick=()=>download('combined-test-template.json',{testId:'',title:'',subjects:['surgery'],topics:['Topic'],startAt:'',endAt:'',durationMinutes:60,marking:{correct:4,incorrect:-1,unattempted:0},questions:[{id:'q1',subject:'surgery',topic:'Topic',stem:'',options:['',''],correctAnswer:'A',explanation:'',difficulty:'moderate',conceptId:''}]});
$('save-draft').onclick=()=>run(async()=>download('combined-test-draft.json',assemble()));
$('publish').onclick=()=>run(async()=>{if(!$('rights').checked)throw Error('Confirm content permission.');if(!reschedule){const raw=JSON.parse($('json').value),plan=importBlueprint(raw);if(plan){const check=compareBlueprint(assemble().questions,plan.rows,plan.images);if(check.warnings.length&&!confirm('The import differs from the prompt blueprint ('+check.warnings.length+' warning(s)). Preview and fix the import, or explicitly continue with the differences?'))return;}}if(!confirm('Schedule this test? Published questions and scoring cannot be edited.'))return;const r=reschedule?await api('reschedule',{rights:true,sourceId:reschedule,testId:$('test-id').value.trim(),title:$('title').value.trim(),startAt:ist($('start').value),endAt:ist($('end').value)}):await api('publish',{rights:true,test:assemble()});await refresh();notice('Scheduled '+r.meta.title+' successfully.');});
async function openTest(t,s){if(s==='active'&&!confirm('Start now? The server timer continues even when you exit.'))return;const r=await api(s==='active'?'start':'load',{testId:t.meta.id});current=r;index=0;seconds={};failedSaves.clear();if(r.attempt.submittedAt)renderResults();else{show('exam');renderQuestion();}}
function tick(){if(view==='home'){const st=tests.map(state).join(',');if(st!==lastStatuses)renderTests();return;}if(view!=='exam'||!current)return;const left=Math.max(0,Math.ceil((current.attempt.deadline-now())/1000));$('timer').textContent=[Math.floor(left/3600),Math.floor(left/60)%60,left%60].map(x=>String(x).padStart(2,'0')).join(':');if(left===0&&!busy&&!current.attempt.submittedAt)run(async()=>{await serial;const r=await api('submit',{testId:current.meta.id});current=r;renderResults();});}
timer=setInterval(tick,1000);
const answer=q=>current.attempt.answers?.[q.id]||{};
function flushTime(){if(!current||view!=='exam'||!shownAt)return;const q=current.questions[index],delta=Math.max(0,Math.floor((performance.now()-shownAt)/1000));if(delta){seconds[q.id]=(seconds[q.id]??answer(q).seconds??0)+delta;save(q.id,{seconds:seconds[q.id]},false);}shownAt=performance.now();}
function save(questionId,change,redraw=true){
 const session=epoch,id=current.meta.id;
 $('exam-status').textContent='Saving…';
 serial=serial.then(async()=>{const merged={...(failedSaves.get(questionId)||{}),...change};if(epoch!==session||current?.meta.id!==id||current.attempt.submittedAt)return;try{const r=await api('answer',{testId:id,questionId,change:merged});if(epoch!==session||current?.meta.id!==id)return;current=r;failedSaves.delete(questionId);if(r.attempt.submittedAt){renderResults();return;}if(view==='exam'){$('exam-status').textContent='Saved';if(redraw)renderQuestion(false);}}catch(e){if(epoch===session){failedSaves.set(questionId,{...(failedSaves.get(questionId)||{}),...merged});$('exam-status').textContent='Not saved — retry your selection';notice(e.message||'Answer could not be saved.',true);}}});
 return serial;
}
function navigate(i){if(i<0||i>=current.questions.length)return;flushTime();index=i;renderQuestion();}
function renderQuestion(resetClock=true){
 const q=current.questions[index],a=answer(q),host=$('question');$('exam-title').textContent=current.meta.title;host.replaceChildren(el('div','Question '+(index+1)+' / '+current.questions.length,'muted'),el('p',q.stem,'stem'));
 if(q.image){const img=el('img',undefined,'question-image');img.src=q.image;img.alt='Question illustration';host.append(img);}
 q.options.forEach((o,i)=>host.append(button(String.fromCharCode(65+i)+'. '+o,()=>save(q.id,{selected:i}),'option'+(a.selected===i?' selected':''))));
 const actions=el('div',undefined,'actions');actions.append(button('Clear answer',()=>save(q.id,{selected:null})),button(a.marked?'Remove review flag':'Mark for review',()=>save(q.id,{marked:!a.marked})));host.append(actions);
 const confidence=el('select');for(const [val,label] of [['','Optional confidence'],['sure','Sure'],['doubt','Confused between options'],['guess','Guessed']]){const o=el('option',label);o.value=val;confidence.append(o);}confidence.value=a.confidence||'';confidence.onchange=()=>save(q.id,{confidence:confidence.value||null});const l=el('label','Confidence');l.append(confidence);host.append(l);
 const palette=$('palette');palette.replaceChildren();current.questions.forEach((item,i)=>{const r=answer(item);palette.append(button(String(i+1),()=>navigate(i),(r.selected!==undefined?'answered ':'')+(r.marked?'marked ':'')+(i===index?'current':'')));});
 $('prev').disabled=index===0;$('next-q').disabled=index===current.questions.length-1;if(resetClock)shownAt=performance.now();tick();
}
$('prev').onclick=()=>navigate(index-1);$('next-q').onclick=()=>navigate(index+1);
$('exam-exit').onclick=()=>run(async()=>{flushTime();await serial;if(failedSaves.size)throw Error('Some answers have not been saved. Retry those selections before exiting.');current=null;await refresh();});
$('submit').onclick=()=>{if(confirm('Submit this attempt? Answers cannot be changed afterward.'))run(async()=>{flushTime();await serial;if(failedSaves.size)throw Error('Some answers have not been saved. Retry those selections before submitting.');current=await api('submit',{testId:current.meta.id});renderResults();});};
function addMetrics(r,host){host.replaceChildren();for(const [label,v] of [['Score',r.score+' / '+r.maxScore],['Accuracy',r.accuracy===null?'—':r.accuracy+'%'],['Correct',r.correct],['Incorrect',r.incorrect],['Unattempted',r.unattempted],['Changed answers',r.changed]]){const box=el('div',undefined,'metric');box.append(el('small',label),el('strong',String(v)));host.append(box);}}
function renderResults(){show('results');$('result-title').textContent=current.meta.title+' · Results';addMetrics(current.attempt.result,$('metrics'));renderAnalysis();renderReview();}
function renderAnalysis(){const h=$('analysis'),r=current.attempt.result;h.replaceChildren(el('h2','Concept assessment'));for(const [title,stats,format] of [['Topic-wise',r.topicStats,(k,v)=>v.label||k],['Subject-wise',r.subjectStats,k=>SUBJECT_LABELS[k]||k],['Difficulty',r.difficultyStats,k=>k],['Confidence',r.confidenceStats,k=>({sure:'Sure',doubt:'Confused',guess:'Guessed'}[k])]]){h.append(el('h3',title));for(const [k,v] of Object.entries(stats||{})){const total=(v.correct||0)+(v.incorrect||0)+(v.unattempted||0),percentage=total?Math.round((v.correct||0)*100/total):0;const row=el('div',undefined,'row between');row.append(el('span',format(k,v)),el('strong', (v.correct||0)+'/'+total+' · '+percentage+'%'));const track=el('div',undefined,'track'),fill=el('div',undefined,'fill');fill.style.width=percentage+'%';track.append(fill);h.append(row,track,el('p','Incorrect: '+(v.incorrect||0)+' · Unattempted: '+(v.unattempted||0),'muted'));}}
 const tally={};for(const value of Object.values(current.attempt.reasons||{}))tally[value]=(tally[value]||0)+1;h.append(el('h3','Mistake reasons'));if(!Object.keys(tally).length)h.append(el('p','Tag incorrect answers below to identify recurring mistakes.','muted'));for(const [k,v] of Object.entries(tally))h.append(el('p',(reasons[k]||k)+': '+v));}
$('review-filter').onchange=renderReview;
function renderReview(){const host=$('review'),filter=$('review-filter').value;host.replaceChildren();for(const [i,q] of current.questions.entries()){const a=answer(q),state=a.selected===undefined?'unattempted':a.selected===q.correctAnswer?'correct':'incorrect';if(filter!=='all'&&!(filter===state||filter==='uncertain'&&['doubt','guess'].includes(a.confidence)||filter==='misconception'&&state==='incorrect'&&a.confidence==='sure'))continue;
 const box=el('article',undefined,'test-card'),top=el('div',undefined,'row between');top.append(el('span','Q'+(i+1)+' · '+q.topic,'muted'),el('span',state,'badge '+(state==='correct'?'active':state==='incorrect'?'missed':'')));box.append(top,el('p',q.stem,'stem'));
 if(q.image){const img=el('img',undefined,'question-image');img.src=q.image;img.alt='Question illustration';box.append(img);}
 q.options.forEach((o,j)=>box.append(el('p',String.fromCharCode(65+j)+'. '+o+(j===q.correctAnswer?' — Correct answer':'')+(j===a.selected?' — Your answer':''),'option '+(j===q.correctAnswer?'correct':j===a.selected?'wrong':''))));
 box.append(el('p','Confidence: '+(a.confidence||'Not recorded')+' · Time: '+(a.seconds??0)+'s · Changes: '+(a.changes||0),'muted'),el('h3','Explanation'),el('p',q.explanation,'review'));for(const [j,ex] of (q.optionExplanations||[]).entries())if(ex)box.append(el('p',String.fromCharCode(65+j)+'. '+ex,'review'));
 if(state!=='correct'){const select=el('select');for(const [v,label] of [['','Choose mistake reason'],...Object.entries(reasons)]){const o=el('option',label);o.value=v;select.append(o);}select.value=current.attempt.reasons?.[q.id]||'';select.onchange=()=>run(async()=>{current=await api('reason',{testId:current.meta.id,questionId:q.id,reason:select.value||null});renderAnalysis();});box.append(select);}
 host.append(box);}if(!host.childElementCount)host.append(el('p','No matching questions.','muted'));}
$('result-back').onclick=()=>run(async()=>{current=null;await refresh();});
