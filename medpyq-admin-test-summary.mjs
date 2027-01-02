/* Admin-only, read-only schedule preview. Never reads database paths or answer keys. */
const panel=globalThis.document?.getElementById('admin-modal-overlay');
const launcher=globalThis.document?.getElementById('admin-fab');
const host=globalThis.document?.getElementById('admin-test-summary');
let generation=0,interval=null,busy=false,open=false;
const fmt=new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
export function upcomingTests(tests,now){
 return (Array.isArray(tests)?tests:[]).map(t=>t?.meta).filter(m=>m&&typeof m.title==='string'&&Number.isFinite(m.startAt)&&m.startAt>now).sort((a,b)=>a.startAt-b.startAt);
}
function visible(){return panel&&launcher&&panel.style.display==='flex'&&launcher.getClientRects().length>0&&document.visibilityState!=='hidden';}
function line(tag,value){const n=document.createElement(tag);n.textContent=value;return n;}
async function refresh(){
 if(!open||busy||!visible())return;
 busy=true;const token=generation;
 try{
  const [{getApps},{getAuth},{getFunctions,httpsCallable}]=await Promise.all([
   import('https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js'),
   import('https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js'),
   import('https://www.gstatic.com/firebasejs/11.0.2/firebase-functions.js')]);
  if(!open||generation!==token||!visible())return;
  const app=getApps().find(a=>a.name==='[DEFAULT]');const auth=app&&getAuth(app);const uid=auth?.currentUser?.uid;
  if(!uid)throw Error('Sign in first');
  const result=(await httpsCallable(getFunctions(app,'us-central1'),'combinedTestApi',{timeout:20000})({action:'list'})).data;
  if(!open||generation!==token||!visible()||auth.currentUser?.uid!==uid)return;
  if(result?.admin!==true||!Number.isFinite(result.serverNow)){host.textContent='Schedule unavailable.';return;}
  const next=upcomingTests(result.tests,result.serverNow);
  const active=(result.tests||[]).filter(t=>t?.status==='active'||t?.status==='in-progress').length;
  host.replaceChildren(line('strong',next.length+' upcoming · '+active+' available/in progress'));
  if(next.length)for(const m of next.slice(0,3))host.append(line('span',m.title+' · '+fmt.format(m.startAt)+' IST'),document.createElement('br'));
  else host.append(line('span','No future tests scheduled.'));
  if(next.length>3)host.append(line('span','+'+(next.length-3)+' more'));
 }catch(e){if(open&&generation===token&&visible())host.textContent='Schedule unavailable. Open Test Series to retry.';}
 finally{busy=false;if(open&&generation!==token)refresh();}
}
function sync(){
 const next=!!visible();if(next===open)return;open=next;generation++;clearInterval(interval);interval=null;
 if(!open){host.textContent='View scheduled tests';return;}
 host.textContent='Loading schedule…';refresh();interval=setInterval(refresh,30000);
}
if(panel&&launcher&&host){const observer=new MutationObserver(sync);observer.observe(panel,{attributes:true,attributeFilter:['style','hidden','class']});observer.observe(launcher,{attributes:true,attributeFilter:['style','hidden','class']});document.addEventListener('visibilitychange',sync);window.addEventListener('pagehide',()=>{open=false;generation++;clearInterval(interval);});sync();}
