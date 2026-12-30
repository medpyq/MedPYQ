import {copySafeFormatting} from './admin-answer-studio.mjs';
import {buildUnifiedRegistry,projectUnified} from './unified-curriculum.mjs';
import {initializeApp,deleteApp} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {getAuth,signInWithCustomToken,signOut,setPersistence,inMemoryPersistence} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {getDatabase,ref,get,set,runTransaction} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js';
import {getFunctions,httpsCallable} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-functions.js';
import {tagLookup} from './global-tag-core.mjs';
import {normalizePG,normalizeProf,dedupeQuestions,sourceLabel,profAliases} from './combined-study.mjs';
import {nativeProgress,nativeRecord,profSubject} from './study-progress.mjs';
import {correctionFor,applyCorrection} from './question-sync.mjs';
import {mapLimit} from './app-core.mjs';
import {isProf,viewerId} from './combined-selection.mjs';
const profConfig={apiKey:'AIzaSyDvPdEhkK1VDkuAqIhlSXPL2MXxlv7Mo9c',authDomain:'mbbs-profs-prep48c.firebaseapp.com',projectId:'mbbs-profs-prep48c',databaseURL:'https://mbbs-profs-prep48c-default-rtdb.firebaseio.com'};
const read=async(db,path)=>(await get(ref(db,path))).val();
const baseFor=q=>isProf(q)?'https://mbbsprofsprep.github.io/MBBS-PROFS-PREP/':location.href;
const allowed=new Set(['P','BR','B','STRONG','I','EM','U','SUB','SUP','UL','OL','LI','TABLE','TBODY','THEAD','TR','TH','TD','H1','H2','H3','H4','H5','H6','TFOOT','CAPTION','COLGROUP','COL','FIGURE','FIGCAPTION','S','DEL','BLOCKQUOTE','PRE','CODE','DIV','SPAN','MARK','FONT','IMG','HR','A']);
const denied=new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','SVG','MATH','FORM','INPUT','BUTTON','LINK','META','TEXTAREA']);
const safeURL=(value,base)=>{if(!value)return '';try{const u=new URL(String(value||''),base);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}};
export function safeMarkup(raw,q){
 raw=String(raw||'');
 if(isProf(q)&&window.marked&&!/^\s*<(?:p|div|table|ul|ol|h[1-6]|section)\b/i.test(raw))raw=window.marked.parse(raw);
 const doc=new DOMParser().parseFromString(raw,'text/html'),out=document.createElement('div');
 function visit(n,parent){
  if(n.nodeType===3){parent.append(document.createTextNode(n.textContent));return;}
  if(n.nodeType!==1||denied.has(n.tagName))return;
  if(!allowed.has(n.tagName)){for(const c of n.childNodes)visit(c,parent);return;}
  const tag=n.tagName==='FONT'?'span':n.tagName.toLowerCase(),e=document.createElement(tag);copySafeFormatting(n,e);
  if(tag==='img'){const u=safeURL(n.getAttribute('src'),baseFor(q));if(!u)return;e.src=u;e.alt=n.getAttribute('alt')||'Question figure';e.loading='lazy';}
  if(tag==='a'){const u=safeURL(n.getAttribute('href'),baseFor(q));if(u){e.href=u;e.target='_blank';e.rel='noopener noreferrer';}}
  if(tag==='td'||tag==='th')for(const k of ['colspan','rowspan']){const v=Number(n.getAttribute(k));if(Number.isInteger(v)&&v>0&&v<=30)e.setAttribute(k,String(v));}
  if(tag==='ol'||tag==='li'||tag==='col')for(const k of ['start','value','span']){const v=Number(n.getAttribute(k));if(Number.isInteger(v)&&v>0&&v<=1000)e.setAttribute(k,String(v));}
  for(const c of n.childNodes)visit(c,e);parent.append(e);
 }
 for(const n of doc.body.childNodes)visit(n,out);return out.innerHTML;
}
function safeImage(q){
 const values=Array.isArray(q.img)?q.img:q.img&&typeof q.img==='object'?Object.keys(q.img).filter(k=>/^\d+$/.test(k)).sort((a,b)=>Number(a)-Number(b)).map(k=>q.img[k]):null;
 const clean=v=>typeof v==='string'?safeURL(v.trim(),baseFor(q)).replace(/'/g,'%27').replace(/"/g,'%22'):'';
 return values?values.map(clean).filter(Boolean):clean(q.img);
}
const bankFor=q=>({college:q.source.slice(5),subject:profSubject(q.subject,q.matchedKey),matchedKey:q.matchedKey});
const nativeKey=q=>({...bankFor(q),id:q.id,...(typeof q.bankRecordKey==='string'?{recordKey:q.bankRecordKey}:{})});
export function createCombinedAdapter({app,auth,db,user,valid}){
 const uid=user.uid,owner='users/'+uid+'/',session=()=>{if(closed||auth.currentUser?.uid!==uid||!valid())throw Error('Study session ended.');};
 let profAuth=null,profDB=null,secondary=null,lease=0,pending=null,linked=false,consented=false,closed=false;
 const fns=getFunctions(app,'us-central1'),open=httpsCallable(fns,'openProfsBridge'),sync=httpsCallable(fns,'syncProfsStudy');
 const call=async data=>{session();const r=await sync(data);session();return r.data;};
 const linkError=data=>data?.reason==='native-unverified'?'Verify your MBBS Profs Prep email first.':data?.reason==='native-missing'?'Sign in to MBBS Profs Prep using the same email first.':'No verified matching MBBS Profs Prep account found.';
 async function connection(){
  session();const saved=await read(db,owner+'combined_progress');consented=saved?.linkedProfs===true;linked=false;
  if(!consented)return {linked:false,consented:false,connectionError:''};
  try{await user.getIdToken(true);const data=await call({action:'read',banks:[]});linked=data.linked===true;return {linked,consented,connectionError:linked?'':linkError(data)};}
  catch(e){return {linked:false,consented,connectionError:e.message||'Study connection unavailable.'};}
 }
 async function bridge(){
  session();if(profAuth?.currentUser&&lease>Date.now()+30000)return;
  if(pending)return pending;
  pending=(async()=>{secondary ||= initializeApp(profConfig,'CombinedNative_'+Math.random().toString(36).slice(2));profAuth=getAuth(secondary);profDB=getDatabase(secondary);
   await setPersistence(profAuth,inMemoryPersistence);const {data}=await open();session();if(typeof data?.token!=='string'||!(data.expiresAt>Date.now()))throw Error('Invalid bridge lease.');
   await signInWithCustomToken(profAuth,data.token);session();lease=data.expiresAt;})();
  try{return await pending;}finally{pending=null;}
 }
 async function close(){closed=true;lease=0;linked=false;consented=false;try{await pending;}catch{}if(profAuth)await signOut(profAuth).catch(()=>{});if(secondary)await deleteApp(secondary).catch(()=>{});}
 async function colleges(){await bridge();const meta=await read(profDB,'bank_meta');session();return Object.keys(meta||{}).filter(k=>/^[a-z0-9_-]{1,40}$/.test(k));}
 async function loadProf(src,subject,reference){
  await bridge();const col=src.slice(5),meta=await read(profDB,'bank_meta/'+col).catch(()=>null),aliases=profAliases(subject);
  for(const key of [...new Set([aliases.find(k=>meta?.[k]),...aliases].filter(Boolean))]){
   try{const bank=await read(profDB,'question_banks/'+col+'/'+key);if(bank){let list=normalizeProf(bank,col,subject,key,reference);const canon=profSubject(subject,key);const overrides=await read(profDB,'question_edits/'+col+'/'+canon+'/overrides').catch(()=>null);const approved=await read(profDB,'cross_links/'+subject+'/global_tags/approved').catch(()=>null);const lookup=tagLookup(approved);
    return list.map(q=>{const edit=overrides?.[q.id.toUpperCase()]||{};return {...q,...Object.fromEntries(['ans_key','options','explanation'].filter(k=>edit[k]!=null).map(k=>[k,edit[k]])),collegeName:bank.collegeName||sourceLabel(src),approvedTags:lookup(col,key,q.id)};});
   }}catch(e){if(!String(e.message).toLowerCase().includes('permission'))throw e;}
  }return [];
 }
 async function load(selection){
  session();const saved=await read(db,owner+'combined_progress');consented=saved?.linkedProfs===true;
  const [catalog,profsCatalog,bm,notes,overrides,approved]=await Promise.all([fetch('combined-curriculum.json').then(r=>r.ok?r.json():{}).catch(()=>({})),fetch('profs-curriculum.json').then(r=>r.ok?r.json():{}).catch(()=>({})),read(db,owner+'bookmarks'),read(db,owner+'preferences/questionNotes'),read(db,'question_edits/'+selection.subject+'/overrides'),read(db,'cross_links/'+selection.subject+'/global_tags/approved').catch(()=>null)]);
  session();const lookup=tagLookup(approved);const entries=Object.entries(overrides||{}).map(([id,edit])=>({id,edit}));
  const results=await mapLimit(selection.sources,3,async src=>{try{const list=src.startsWith('prof:')?await loadProf(src,selection.subject,profsCatalog?.[selection.subject]):normalizePG(await read(db,'question_banks/'+src+'/'+selection.subject),src,selection.subject,catalog?.[selection.subject]).map(q=>{try{return {...q,...applyCorrection(q,correctionFor(q,q.source,entries)),approvedTags:lookup(src,selection.subject,q.id)};}catch{return {...q,approvedTags:lookup(src,selection.subject,q.id)};}});return {src,list};}catch(e){return {src,list:[],error:e.message};}});
  const sharedState=await read(db,'cross_links/'+selection.subject+'/unified_curriculum').catch(e=>{results.push({src:'Shared curriculum',error:e.message});return null;});
  const registry=buildUnifiedRegistry(selection.subject,catalog?.[selection.subject],profsCatalog?.[selection.subject],sharedState);
  session();const questions=dedupeQuestions(results.flatMap(x=>x.list)).filter(q=>/^[A-Za-z0-9_-]{1,120}$/.test(q.id)&&/^[A-Za-z0-9_-]{1,120}$/.test(q.q)).map(q=>projectUnified(q,registry)),prof=questions.filter(isProf),banks=[...new Map(prof.map(q=>{const b=bankFor(q);return [b.college+'/'+b.subject,b];})).values()];
   for(const b of banks){const ids=prof.filter(q=>{const x=bankFor(q);return x.college===b.college&&x.subject===b.subject;}).map(q=>q.id);if(ids.length<=4000)b.ids=ids;}
  const records={},bookmarks={},personalNotes={};linked=false;
  await mapLimit(selection.sources.filter(s=>!s.startsWith('prof:')),3,async src=>{
   const solved=await read(db,owner+'solved/'+src+'/'+selection.subject);
   for(const q of questions.filter(q=>q.source===src)){const id=viewerId(q),r=nativeProgress(solved?.[q.id],q.ans_key);if(r)records[id]=r;if(bm?.[q.id])bookmarks[id]=bm[q.id];if(notes?.[src]?.[q.id])personalNotes[id]=notes[src][q.id].text||'';}
  });
  let connectionError='';
  if(selection.sources.some(s=>s.startsWith('prof:'))&&consented){
   try{
    const groups=[];for(let i=0;i<banks.length;i+=30)groups.push(banks.slice(i,i+30));if(!groups.length)groups.push([]);
    linked=true;
    for(const group of groups){
     const data=await call({action:'read',banks:group});
     if(data.linked!==true){linked=false;connectionError=linkError(data);break;}
     for(const q of prof){const b=bankFor(q),id=viewerId(q),r=nativeProgress(data.records?.[b.college+'/'+b.subject]?.[q.id],q.ans_key);if(r)records[id]=r;const key=b.college+'/'+b.subject+'/'+q.id;if(data.bookmarks?.[key])bookmarks[id]=data.bookmarks[key];if(data.notes?.[key])personalNotes[id]=data.notes[key].text||'';}
    }
   }catch(e){linked=false;connectionError=e.message;}
  }
  session();return {questions:questions.map(q=>({...q,uid:viewerId(q),examKey:q.source,ans_key:/^[A-F]$/.test(String(q.ans_key||'').toUpperCase())?String(q.ans_key).toUpperCase():'',topic:q.chapters,year:sourceLabel(q.source)+(q.batch?' · '+q.batch:''),stem:safeMarkup(q.stem,q),options:q.options.map(o=>safeMarkup(o,q)),explanation:safeMarkup(q.explanation||q.answer||'',q),img:safeImage(q)})),records,bookmarks,notes:personalNotes,linked,consented,resume:saved?.resume,errors:results.filter(r=>r.error).map(r=>sourceLabel(r.src)+' unavailable'),connectionError};
 }
 async function mark(q,value){
  session();if(isProf(q)){if(!linked)throw Error('Link your verified Profs account on the selection page.');const result=await call({action:'mark',...nativeKey(q),value});if(!result.linked)throw Error('Account link unavailable.');if(Object.prototype.hasOwnProperty.call(result,'record'))return nativeProgress(result.record,q.ans_key);
   // Older deployed study functions acknowledge the write without returning a record.
   const b=bankFor(q),fresh=await call({action:'read',banks:[b]});if(!fresh.linked)throw Error('Account link unavailable.');
   return nativeProgress(fresh.records?.[b.college+'/'+b.subject]?.[q.id],q.ans_key);}
  const r=ref(db,owner+'solved/'+q.source+'/'+q.subject+'/'+q.id),record=nativeRecord(value);
  if(value&&['read','left'].includes(value.state)){const tx=await runTransaction(r,old=>old?.ans||['correct','wrong'].includes(old?.state)||value.state==='read'&&old?old:record);session();return nativeProgress(tx.snapshot.val(),q.ans_key);}
  await set(r,record);session();return nativeProgress(record,q.ans_key);
 }
 async function bookmark(q,saved,nextReview){
  session();if(isProf(q)){if(!linked)throw Error('Link the verified accounts first.');const r=await call({action:'bookmark',...nativeKey(q),saved});if(!r.linked)throw Error('Link unavailable.');return;}
  await set(ref(db,owner+'bookmarks/'+q.id),saved?{exam:q.source,subject:q.subject,current_step:1,next_review_date:nextReview}:null);session();
 }
 async function note(q,text){session();text=String(text).trim().slice(0,500);
  if(isProf(q)){if(!linked)throw Error('Link the verified accounts first.');const r=await call({action:'note',...nativeKey(q),text});if(!r.linked)throw Error('Link unavailable.');}
  else await set(ref(db,owner+'preferences/questionNotes/'+q.source+'/'+q.id),text?{text,updatedAt:Date.now()}:null);session();return text;
 }
 async function explanation(q,raw=false){session();if(!isProf(q))return q.explanation;await bridge();const b=bankFor(q);const pending=read(profDB,'answers/'+b.college+'/'+b.subject+'/'+q.id+'/text');const result=await (raw?pending:pending.catch(()=>null));session();return raw?(result??q.explanation??''):(result?safeMarkup(result,q):q.explanation||'<em>No answer uploaded.</em>');}
 async function edit(q,ans,explanation){const result=await call({action:'edit',...nativeKey(q),ans,explanation});if(result.status!=='saved')throw Error('Correction failed.');}
 async function resume(selection,qid){session();await set(ref(db,owner+'combined_progress/resume'),{selection,qid,updatedAt:Date.now()});}
 return {load,close,colleges,connection,mark,bookmark,note,explanation,edit,resume};
}


