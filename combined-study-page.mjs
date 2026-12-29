import {withDeadline,checkStudyAccess} from './combined-startup.mjs?v=20261229-startup2';
import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {getDatabase,ref,get,set,onValue} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js';
import {isAdminUser,isSharedStudyAdmin,loadPlusGrant,plusEmailKey,hasPlusGrant} from './roles.mjs';
import {questionGroups,countPairs,migrateChapters,natural} from './curriculum-core.mjs';
import {renderChapterPicker,syncParents,refreshCounts,examQuestions} from './curriculum-ui.mjs';
import {COLLEGES,EXAM_LABELS,SUBJECT_LABELS,sourceLabel,filterQuestions} from './combined-study.mjs';
import {selectionURL,validSelection,viewerId} from './combined-selection.mjs';
import {createCombinedAdapter} from './combined-native-adapter.mjs?v=20261226-2';
const app=initializeApp({apiKey:'AIzaSyAp8tKgVyc6PC-yt0Nv4nOOtH8B8jCaSYE',authDomain:'medpyq-elearning.firebaseapp.com',projectId:'medpyq-elearning',databaseURL:'https://medpyq-elearning-default-rtdb.firebaseio.com'}),auth=getAuth(app),db=getDatabase(app);
const $=id=>document.getElementById(id),read=async(path)=>(await get(ref(db,path))).val();
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
let authRun=0,consentRevision=0,user=null,authorized=false,adapter=null,subject=null,questions=[],progress={},bookmarks={},resume=null,linkedConsent=false,linkedAccount=false,connectionMessage='',version=0,stopGrant=null,expiryTimer=null,loadedSources=[],currentCollegeKeys=[...COLLEGES];
const selected=id=>[...$(id).querySelectorAll('input:checked:not(.curriculum-parent)')].map(x=>x.value);
const checkList=(id,values,label,defaults=[])=>{const host=$(id);host.replaceChildren();for(const val of values){const input=el('input');input.type='checkbox';input.value=val;input.checked=defaults.includes(val);const l=el('label');l.append(input,el('span',label(val)));host.append(l);}};
const valid=()=>authorized&&auth.currentUser?.uid===user?.uid;
function lock(message){authorized=false;version++;consentRevision++;$('role').textContent='';clearTimeout(expiryTimer);stopGrant?.();stopGrant=null;adapter?.close();adapter=null;questions=[];progress={};bookmarks={};resume=null;linkedConsent=false;linkedAccount=false;connectionMessage='';loadedSources=[];$('app').hidden=true;$('status').textContent=message;$('status').setAttribute('aria-busy',String(message==='Checking Admin / Plus access…'));$('source-status').setAttribute('aria-busy','false');}
function expiry(at){clearTimeout(expiryTimer);expiryTimer=setTimeout(()=>{if(at<=Date.now())lock('Plus access expired.');else expiry(at);},Math.min(2147483647,Math.max(0,at-Date.now()+10)));}
const subjectGroups=[['Preclinical subjects',['anatomy','physiology','biochemistry']],['Paraclinical subjects',['pathology','pharmacology','microbiology','fmt','cfm']],['Clinical subjects',['medicine','surgery','ent','ophthalmology','obg','paediatrics','orthopaedics','psychiatry','dermatology','anaesthesia','radiology']]];
const subjectIcons={anatomy:'bone',physiology:'heart-pulse',biochemistry:'flask',pathology:'microscope',pharmacology:'pills',microbiology:'bacteria',fmt:'scale-balanced',cfm:'people-group',medicine:'stethoscope',surgery:'scissors',ent:'ear-listen',ophthalmology:'eye',obg:'person-pregnant',paediatrics:'baby',orthopaedics:'bone',psychiatry:'brain',dermatology:'hand',anaesthesia:'syringe',radiology:'x-ray'};
function renderSubjects(){
 const host=$('subjects'),query=$('subject-search').value.trim().toLowerCase();host.replaceChildren();let matched=0;
 for(const [label,keys] of subjectGroups){const group=el('section',null,'subject-group'),grid=el('div',null,'grid');group.append(el('h2',label),grid);
 for(const key of keys){const name=SUBJECT_LABELS[key];if(!name||query&&!([name,key].join(' ').toLowerCase().includes(query)))continue;
 const b=el('button',null,'subject');b.type='button';const icon=el('i',null,'fa-solid fa-'+subjectIcons[key]);icon.setAttribute('aria-hidden','true');b.append(icon,el('span',name));b.onclick=()=>openSubject(key);grid.append(b);matched++;}
 if(grid.childElementCount)host.append(group);}
 $('subject-empty').hidden=matched>0;
}
function renderResume(){
 const saved=validSelection(resume?.selection);$('resume-card').hidden=!saved;
 if(saved){$('resume-title').textContent=SUBJECT_LABELS[saved.subject];$('resume-detail').textContent=saved.chapters.length?saved.chapters.slice(0,2).join(' · '):saved.sources.map(sourceLabel).join(' · ');}
}
function showHome(){
 $('workspace').hidden=true;$('home').hidden=false;renderResume();
 $('subject-search').value='';renderSubjects();
}
$('subject-search').oninput=renderSubjects;
function accessError(message){
 lock(message);const retry=el('button','Retry access check','btn secondary');retry.type='button';retry.onclick=()=>location.reload();$('status').append(' ',retry);
}
onAuthStateChanged(auth,async u=>{
 const run=++authRun;lock('Checking Admin / Plus access…');user=u;
 if(!u){$('status').setAttribute('aria-busy','false');$('status').textContent='Sign in to MedPYQ first. ';const a=el('a','Sign in');a.href='index.html?combined=1';$('status').append(a);return;}
 const current=()=>run===authRun&&auth.currentUser?.uid===u.uid;
 try{
  const {allowed,admin,grant}=await checkStudyAccess(u,{isAdmin:isAdminUser,loadGrant:member=>loadPlusGrant(member,key=>read('plus_members/'+key))});
  if(!current())return;
  if(!allowed){lock('This area is reserved for eligible Admin / Plus members.');return;}
  authorized=true;adapter=createCombinedAdapter({app,auth,db,user:u,valid});$('role').textContent=admin?'Admin':'Plus';
  if(!admin&&!isSharedStudyAdmin(u)){expiry(grant.expiresAt);stopGrant=onValue(ref(db,'plus_members/'+plusEmailKey(u.email)),s=>{if(!current())return;if(!hasPlusGrant(u,s.val()))lock('Plus access expired or revoked.');else expiry(s.val().expiresAt);},()=>{if(current())accessError('Membership could not be verified.');});}
  if(!valid()||!current())return;
  // The optional resume record is NOT an access requirement. Never block the subject list on it.
  $('status').setAttribute('aria-busy','false');$('status').textContent='';$('app').hidden=false;showHome();
  const consentAtStart=consentRevision;
  try{
   const saved=await withDeadline(read('users/'+u.uid+'/combined_progress'),9000,'Study progress');
   if(!current()||!valid())return;
   resume=saved?.resume;renderResume();
   if(consentRevision===consentAtStart){linkedConsent=saved?.linkedProfs===true;if(!$('workspace').hidden){renderConnection();if(linkedConsent)refreshConnection().catch(()=>{});}}
  }catch(e){console.warn('Resume temporarily unavailable',e);}
 }catch(e){if(current())accessError('Could not verify your Admin / Plus access. Check your connection and retry.');}
},()=>{authRun++;accessError('Could not restore your sign-in session. Check your connection and retry.');});
function currentSelection(){return validSelection({subject,sources:[...selected('colleges').map(c=>'prof:'+c),...selected('exams')],units:selected('units'),chapters:selected('chapters'),years:selected('batches'),tag:$('shared-tag')?.value||'',status:$('status-filter').value,kind:$('kind-filter').value,query:$('search').value});}
function openSubject(key){
 if(!valid())return;version++;subject=key;questions=[];progress={};bookmarks={};loadedSources=[];
 $('home').hidden=true;$('workspace').hidden=false;$('subject-title').textContent=SUBJECT_LABELS[key];$('source-panel').open=true;$('college-panel').open=false;$('college-search').value='';$('kind-filter').value='all';window.refreshMedpyqSelects?.();$('filters').hidden=true;$('open-panel').hidden=true;$('sync-notice').hidden=true;$('source-status').setAttribute('aria-busy','false');$('load').disabled=false;$('source-status').textContent='Choose sources, then load chapters and progress.';
 renderConnection();
 if(linkedConsent)refreshConnection().catch(()=>{});
 checkList('colleges',currentCollegeKeys,k=>sourceLabel('prof:'+k),['deoghar']);checkList('exams',Object.keys(EXAM_LABELS),e=>EXAM_LABELS[e],['neet-pg']);updateSourceSummary();
 const v=version;adapter.colleges().then(extra=>{if(!valid()||v!==version)return;const old=selected('colleges');currentCollegeKeys=[...new Set([...COLLEGES,...extra])];checkList('colleges',currentCollegeKeys,k=>sourceLabel('prof:'+k),old);filterColleges();updateSourceSummary();}).catch(()=>{});
}
$('back').onclick=()=>{version++;showHome();};
$('resume-study').onclick=()=>{if(valid()&&validSelection(resume?.selection))location.href=selectionURL(resume.selection);};
function renderConnection(){
 $('profs-connect').textContent=linkedAccount?'Disconnect study progress':linkedConsent?'Retry study connection':'Link study progress';
 const status=$('profs-connected');status.textContent=linkedAccount?'Connected':linkedConsent?(connectionMessage||'Checking connection…'):'Not connected';
 if(!linkedAccount&&linkedConsent&&/verify|matching/i.test(connectionMessage)){
  const link=el('a','Verify account');link.href='https://mbbsprofsprep.github.io/MBBS-PROFS-PREP/?verifyStudy=1';link.target='_blank';link.rel='noopener';status.append(' ',link);
 }
}
async function refreshConnection(){
 const owner=user.uid,activeAdapter=adapter;
 const result=await activeAdapter.connection();if(!valid()||owner!==user.uid||adapter!==activeAdapter)return;
 linkedConsent=result.consented;linkedAccount=result.linked;connectionMessage=result.connectionError;renderConnection();
}
$('profs-connect').onclick=async()=>{
 if(!valid())return;const owner=user.uid,next=!linkedAccount;
 if(!confirm(next?'Share and restore personal study progress, bookmarks and notes between your verified accounts?':'Disconnect shared progress? Existing records will not be deleted.'))return;
 $('profs-connect').disabled=true;consentRevision++;
 try{await set(ref(db,'users/'+owner+'/combined_progress/linkedProfs'),next);if(!valid()||owner!==user.uid)return;linkedConsent=next;linkedAccount=false;connectionMessage='';renderConnection();await refreshConnection();
 if(!valid()||owner!==user.uid)return;$('sync-notice').hidden=true;$('open-panel').hidden=true;
 if(next&&linkedAccount&&currentSelection())await $('load').onclick();
 }catch(e){if(valid()&&owner===user.uid){connectionMessage=e.message;renderConnection();}}finally{$('profs-connect').disabled=false;}
};
$('load').onclick=async()=>{
 const selection=currentSelection();if(!selection||!valid()){$('source-status').textContent='Choose at least one source.';return;}const v=++version;
 $('load').disabled=true;$('source-status').setAttribute('aria-busy','true');$('source-status').textContent='Loading selected sources…';$('open-panel').hidden=true;
 try{const result=await withDeadline(adapter.load({...selection,units:[],chapters:[],batches:[],query:'',status:'all',kind:'all'}),45000,'Loading selected sources');if(!valid()||version!==v)return;
 questions=result.questions;progress={};bookmarks=result.bookmarks;for(const q of questions)if(result.records[viewerId(q)])progress[q.key]=result.records[viewerId(q)];
 loadedSources=selection.sources;
 const values=k=>[...new Set(questions.flatMap(q=>q[k]||[]))].filter(Boolean).sort((a,b)=>String(a).localeCompare(String(b),undefined,{numeric:true}));
 // Batch filters are native viewer's source-labelled years.
 $('units').replaceChildren();const unitHost=$('units').closest('details')||$('units').parentElement;if(unitHost&&!unitHost.contains($('chapters')))unitHost.hidden=true;const pairs=questions.flatMap(q=>q.chapterGroups||[]);renderChapterPicker($('chapters'),questionGroups(questions),{questions,valueFor:(u,c)=>pairs.find(p=>p.unit===u&&p.chapter===c)?.id||c,onChange:()=>{},onBatch:applyFilters});const ex=examQuestions(questions);renderChapterPicker($('batches'),questionGroups(ex),{questions:ex,kind:'exam',placeholder:'Search exam or batch',onBatch:applyFilters});let tag=$('shared-tag');if(!tag){tag=el('select');tag.id='shared-tag';tag.setAttribute('aria-label','Topic tags');$('kind-filter').parentElement.after(tag);tag.onchange=applyFilters;}tag.replaceChildren(new Option('All approved topic tags',''),...[...new Set(questions.flatMap(q=>(q.approvedTags||[]).map(t=>t.title)))].sort(natural).map(t=>new Option(t,t)));
 $('search').value='';if($('shared-tag'))$('shared-tag').value='';$('status-filter').value='all';$('kind-filter').value='all';window.refreshMedpyqSelects?.();$('filters').hidden=false;$('source-panel').open=false;
 $('source-status').textContent=result.errors.join(' · ');
 if(selection.sources.some(s=>s.startsWith('prof:'))){linkedAccount=result.linked;linkedConsent=result.consented;connectionMessage=result.connectionError;renderConnection();}
 $('sync-notice').hidden=!selection.sources.some(s=>s.startsWith('prof:'))||result.linked;
 $('sync-notice').textContent=result.connectionError||'Link study progress with the same verified email.';
 if(!result.linked&&selection.sources.some(s=>s.startsWith('prof:')))$('source-panel').open=true;
 applyFilters();
 }catch(e){if(v===version){$('source-status').textContent='Unable to load: '+e.message;$('source-panel').open=true;$('filters').hidden=true;$('open-panel').hidden=true;}}finally{if(v===version){$('load').disabled=false;$('source-status').setAttribute('aria-busy','false');}}
};
function updateSourceSummary(){const n=selected('colleges').length,m=selected('exams').length;$('source-summary').textContent=`${n} college${n===1?'':'s'} · ${m} entrance exam${m===1?'':'s'}`;$('college-count').textContent=n+' selected';$('exam-count').textContent=m+' selected';}
function filterColleges(){const query=$('college-search').value.trim().toLowerCase();for(const row of $('colleges').querySelectorAll('label'))row.hidden=!!query&&!row.textContent.toLowerCase().includes(query);}
$('college-search').oninput=filterColleges;
function applyFilters(){if(!valid())return;updateSourceSummary();if($('filters').hidden)return;const s=currentSelection();const validSources=s&&s.sources.join('|')===loadedSources.join('|');
 const matched=validSources?filterQuestions(questions,s,progress).filter(q=>s.status!=='saved'||bookmarks[viewerId(q)]):[];if(validSources){const base=filterQuestions(questions,{...s,chapters:[],units:[]},progress).filter(q=>s.status!=='saved'||bookmarks[viewerId(q)]);refreshCounts($('chapters'),base);refreshCounts($('batches'),examQuestions(filterQuestions(questions,{...s,years:[]},progress).filter(q=>s.status!=='saved'||bookmarks[viewerId(q)])),'exam');}syncParents($('chapters'));syncParents($('batches'));
 $('open-panel').hidden=false;$('open-qbank').disabled=!matched.length;$('selection-count').textContent=validSources?matched.length+' matching question'+(matched.length===1?'':'s'):'Sources changed. Load them again.';
}
for(const id of ['units','chapters','batches','status-filter','kind-filter','colleges','exams'])$(id).onchange=applyFilters;$('search').oninput=applyFilters;
$('reset').onclick=()=>{$('search').value='';if($('shared-tag'))$('shared-tag').value='';$('status-filter').value='all';$('kind-filter').value='all';window.refreshMedpyqSelects?.();for(const id of ['units','chapters','batches'])$(id).querySelectorAll('input').forEach(n=>n.checked=false);syncParents($('chapters'));syncParents($('batches'));applyFilters();};
$('open-qbank').onclick=()=>{if(valid()&&!$('open-qbank').disabled)location.href=selectionURL(currentSelection());};

