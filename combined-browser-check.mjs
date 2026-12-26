// Local fixture browser test. No production Firebase or network access.
import {createRequire} from 'node:module';const {chromium}=createRequire(import.meta.url)('playwright');
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
const root=process.cwd(), server=createServer(async(req,res)=>{
 try{const path=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!path.startsWith(root+'/'))throw Error('bad path');const body=await readFile(path);res.setHeader('Content-Type',({'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.css':'text/css'})[extname(path)]||'text/plain');res.end(body);}catch{res.statusCode=404;res.end('missing');}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const dbModule=`
const fx=()=>window.fixture;
export const getDatabase=app=>({project:app.options.projectId});
export const ref=(db,path='')=>({db,path});
const tree=r=>r.db.project==='medpyq-elearning'?fx().med:fx().prof;
function val(r){return r.path.split('/').filter(Boolean).reduce((v,k)=>v?.[k],tree(r))??null;}
function write(r,value){const a=r.path.split('/').filter(Boolean),last=a.pop();let t=tree(r);for(const k of a)t=t[k]||={};if(value===null)delete t[last];else t[last]=structuredClone(value);fx().writes.push([r.db.project,r.path,value]);}
const snap=v=>({val:()=>v,exists:()=>v!==null});
export const get=async r=>snap(val(r));export const set=async(r,v)=>write(r,v);
export const update=async(r,v)=>{for(const [k,x]of Object.entries(v))write({db:r.db,path:r.path+'/'+k},x);};
export const onValue=(r,cb)=>{fx().listeners.push({r,cb});queueMicrotask(()=>cb(snap(val(r))));return()=>{};};
export const runTransaction=async(r,fn)=>{const value=fn(val(r));write(r,value);return {snapshot:snap(value)};};
export const remove=r=>set(r,null);
`;
const appModule=`export const initializeApp=(options,name='default')=>({options,name});export const deleteApp=async()=>{};`;
const authModule=`
export const getAuth=app=>({app,currentUser:app.name==='default'?window.fixture.user:null});
export const onAuthStateChanged=(auth,cb)=>{queueMicrotask(()=>cb(auth.currentUser));return()=>{};};
export const signOut=async auth=>{auth.currentUser=null;};
export const setPersistence=async()=>{};export const inMemoryPersistence={};
export const signInWithCustomToken=async(auth)=>{auth.currentUser={uid:'bridge'};return {user:auth.currentUser};};
`;
const fnsModule=`
export const getFunctions=()=>({});
export const httpsCallable=(f,name)=>async payload=>{
 const fx=window.fixture;if(name==='openProfsBridge')return {data:{token:'fake',expiresAt:Date.now()+600000}};
 if(payload.action==='read')return {data:{linked:true,records:fx.records,bookmarks:fx.bookmarks,notes:fx.notes}};
 const key=payload.college+'/'+payload.subject,full=key+'/'+payload.id;fx.calls.push(payload);
 if(payload.action==='mark'){const record=payload.value?{...payload.value,correct:payload.value.state==='correct',timestamp:Date.now()}:null;(fx.records[key]||={})[payload.id]=record;return {data:{linked:true,record}};}
 if(payload.action==='bookmark'){fx.bookmarks[full]=payload.saved?{current_step:1}:null;return {data:{linked:true}};}
 if(payload.action==='note'){fx.notes[full]={text:payload.text};return {data:{linked:true}};}return {data:{status:'saved'}};
};
`;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
async function setup({role='plus',width=390,resume=null}={}){
 const page=await browser.newPage({viewport:{width,height:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>d.type()==='prompt'?d.accept('Fixture note'):d.accept());
 await page.addInitScript(({role,resume})=>{
  const uid='fixtureUser',email='friend@example.com',future=Date.now()+86400000;
  window.fixture={user:role==='guest'?null:{uid,email,emailVerified:true},listeners:[],writes:[],calls:[],records:{'deoghar/MEDICINE':{M1:{ans:'B',correct:false,timestamp:1}},'delhi/MEDICINE':{M1:{state:'read'}}},bookmarks:{},notes:{},med:{users:{[uid]:{accessLevel:'pro',planExpiry:future,combined_progress:{linkedProfs:true,resume},bookmarks:{},solved:{'neet-pg':{medicine:{N1:{ans:'A',correct:true}}}}}},plus_members:{'friend@example%2Ecom':{enabled:role==='plus'||role==='expired',email,name:'Friend',expiresAt:role==='expired'?1:future}},question_banks:{'neet-pg':{medicine:{N1:{q:'N1',stem:'Native entrance question',options:['Alpha','Beta'],ans_key:'A',topic:'Cardiology',exam:'NEET PG',year_paper:'2025',explanation:'<p>Answer</p>'}}}},cross_links:{medicine:{}},question_edits:{medicine:{overrides:{}}}},prof:{bank_meta:{deoghar:{MEDICINE:true},delhi:{MEDICINE:true}},question_banks:{deoghar:{MEDICINE:{collegeName:'AIIMS Deoghar',qnaData:[{q:'M1',stem:'Deoghar professional question',options:['Alpha','Beta'],ans_key:'A',chapter:'Cardiology',examBatch:'2024'}]}},delhi:{MEDICINE:{collegeName:'AIIMS Delhi',qnaData:[{q:'M1',stem:'Delhi professional question',options:['Alpha','Beta'],ans_key:'B',chapter:'Cardiology',examBatch:'2024'}]}}},answers:{deoghar:{MEDICINE:{M1:{text:'<p>Deoghar explanation</p>'}}},delhi:{MEDICINE:{M1:{text:'<p>Delhi explanation</p>'}}}}}};
 },{role,resume});
 await page.route('**/*',async route=>{const u=route.request().url();if(u.startsWith(base))return route.continue();const mod=u.includes('firebase-app.js')?appModule:u.includes('firebase-auth.js')?authModule:u.includes('firebase-database.js')?dbModule:u.includes('firebase-functions.js')?fnsModule:null;if(mod!==null)return route.fulfill({status:200,contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:mod});if(u.includes('marked.min.js'))return route.fulfill({status:200,contentType:'text/javascript',body:'window.marked={parse:s=>s}'});return route.abort();});
 return {page,errors};
}
try{
 const {page,errors}=await setup();
 await page.goto(base+'/combined-study.html');await page.getByRole('button',{name:'Medicine',exact:true}).click();await page.getByRole('button',{name:'Load selected sources'}).click();await page.getByRole('button',{name:'Open QBank'}).waitFor();await page.getByRole('button',{name:'Open QBank'}).click();
 await page.waitForURL('**/viewer.html?**');await page.locator('#ud-card-area .ud-card').waitFor({timeout:10000});
 assert.match(await page.locator('#ud-card-area').innerText(),/Deoghar professional question/);assert.equal(await page.locator('.ud-option.wrong').count(),1);
 await page.getByRole('button',{name:'Reset Question'}).click();await page.waitForFunction(()=>window.fixture.calls.some(x=>x.action==='mark'&&x.value===null));
 await page.locator('.ud-option').first().click();await page.waitForFunction(()=>window.fixture.calls.some(x=>x.action==='mark'&&x.value?.ans==='A'));
 await page.getByRole('button',{name:'Save',exact:true}).click();await page.waitForFunction(()=>window.fixture.calls.some(x=>x.action==='bookmark'));
 await page.getByRole('button',{name:'Personal note'}).click();await page.waitForFunction(()=>window.fixture.calls.some(x=>x.action==='note'));
 await page.getByRole('button',{name:'Next Question'}).click();await page.waitForFunction(()=>document.querySelector('#ud-card-area').innerText.includes('Native entrance question'));
 assert.equal(await page.locator('.ud-option.correct').count(),1);assert.equal(errors.length,0,errors.join('\n'));if(process.env.QBANK_SCREENSHOT)await page.screenshot({path:process.env.QBANK_SCREENSHOT});await page.evaluate(()=>{const g=window.fixture.med.plus_members['friend@example%2Ecom'];g.enabled=false;for(const l of window.fixture.listeners)if(l.r.path==='plus_members/friend@example%2Ecom')l.cb({val:()=>g});});await page.locator('#paywall-overlay').waitFor({state:'visible'});assert.equal(await page.locator('.ud-card').count(),0);await page.close();
 const paid=await setup({role:'paid'});await paid.page.goto(base+'/viewer.html?combined=1&subject=medicine&source=neet-pg');await paid.page.locator('#paywall-overlay').waitFor({state:'visible'});assert.equal(await paid.page.locator('.ud-card').count(),0);await paid.page.close();
 for(const role of ['guest','expired']){const denied=await setup({role});await denied.page.goto(base+'/viewer.html?combined=1&subject=medicine&source=neet-pg');await denied.page.locator('#paywall-overlay').waitFor({state:'visible'});assert.equal(await denied.page.locator('.ud-card').count(),0);await denied.page.close();}
 const restore=await setup({resume:{selection:{subject:'medicine',sources:['prof:deoghar','prof:delhi'],units:[],chapters:[],batches:[],years:[],status:'all',query:''},qid:'prof%3Adelhi%7CM1'}});await restore.page.goto(base+'/viewer.html?combined=1&subject=medicine&source=prof%3Adeoghar&source=prof%3Adelhi');await restore.page.locator('#ud-card-area .ud-card').waitFor();assert.match(await restore.page.locator('#ud-card-area').innerText(),/Delhi professional question/);await restore.page.close();
 const native=await setup({role:'paid',width:1024});await native.page.goto(base+'/viewer.html?subject=medicine&exam=neet-pg');await native.page.locator('#ud-card-area .ud-card').waitFor({timeout:10000});assert.match(await native.page.locator('#ud-card-area').innerText(),/Native entrance question/);assert.equal(await native.page.locator('#combined-back').isVisible(),false);assert.equal(native.errors.length,0,native.errors.join('\n'));await native.page.close();
 console.log('PASS: selector → original native renderer; Profs attempts/reset/bookmark/note; native PG progress; paid-only denial; ordinary QBank regression.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
