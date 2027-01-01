import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm,access,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';

const pages=['index.html','viewer.html','test-engine.html'];
const source=name=>readFile(new URL('./'+name,import.meta.url),'utf8');

test('hosting ships both usage files and rejects an unlisted browser module',async()=>{
 const temp=await mkdtemp(join(tmpdir(),'medpyq-usage-hosting-'));
 try{
  const script=await source('hosting-prepare.mjs');
  const names=[...script.match(/const clientFiles = \[([\s\S]*?)\];/)[1].matchAll(/"([^"]+)"/g)].map(m=>m[1]);
  assert.ok(names.includes('usage-client.mjs'));
  assert.ok(names.includes('admin-usage.html'));
  for(const name of names)await writeFile(join(temp,name),'');
  await writeFile(join(temp,'hosting-prepare.mjs'),script);
  for(const name of [...pages,'admin-usage.html','usage-client.mjs'])await writeFile(join(temp,name),await source(name));
  const build=()=>execFileSync(process.execPath,[join(temp,'hosting-prepare.mjs')],{encoding:'utf8'});
  const first=build().match(/Combined Study release: ([0-9a-f]{16})/)[1];
  for(const name of ['usage-client.mjs','admin-usage.html'])await access(join(temp,'hosting-dist',name));
  for(const page of pages)assert.match(await readFile(join(temp,'hosting-dist',page),'utf8'),new RegExp('usage-client\\.mjs\\?v='+first));
  await writeFile(join(temp,'hosting-dist','stale-private-file.json'),'fixture');
  await writeFile(join(temp,'usage-client.mjs'),'// new usage release');
  const second=build().match(/Combined Study release: ([0-9a-f]{16})/)[1];
  assert.notEqual(first,second);
  assert.deepEqual((await readdir(join(temp,'hosting-dist'))).sort(),names.sort());
  for(const page of pages)assert.match(await readFile(join(temp,'hosting-dist',page),'utf8'),new RegExp('usage-client\\.mjs\\?v='+second));
  await writeFile(join(temp,'index.html'),"import './missing-dependency.mjs';");
  const failed=spawnSync(process.execPath,[join(temp,'hosting-prepare.mjs')],{encoding:'utf8'});
  assert.notEqual(failed.status,0);
  assert.match(failed.stderr,/Missing hosting dependency: index\.html -> missing-dependency\.mjs/);
  assert.match(await readFile(join(temp,'hosting-dist','index.html'),'utf8'),new RegExp('usage-client\\.mjs\\?v='+second));
  await writeFile(join(temp,'index.html'),'<script src="/nested/missing.js?version=1"></script>');
  const nested=spawnSync(process.execPath,[join(temp,'hosting-prepare.mjs')],{encoding:'utf8'});
  assert.notEqual(nested.status,0);
  assert.match(nested.stderr,/Missing hosting dependency: index\.html -> nested\/missing\.js/);
 }finally{await rm(temp,{recursive:true,force:true});}
});

const flush=()=>new Promise(resolve=>setImmediate(resolve));
for(const page of pages)test(page+' activity reporter is optional and respects current session',async()=>{
 const html=await source(page);
 assert.doesNotMatch(html,/import\s*\{createUsageReporter\}\s*from/);
 const marker='        // Activity tracking is optional.';
 const start=html.indexOf(marker);
 assert.notEqual(start,-1);
 const end=html.indexOf('\n        };',html.indexOf('const usageReporter={',start));
 assert.ok(end>start);
 const block=html.slice(start,end+'\n        };'.length);
 assert.ok(block.includes("import('./usage-client.mjs')"));
 const make=new Function('app','auth','load','console',block.replace("import('./usage-client.mjs')","load()")+'\nreturn usageReporter;');
 const warnings=[],auth={currentUser:null};let loads=0;
 const quiet=make({},auth,()=>{loads++;return Promise.reject(new Error('missing module'));},{warn:(...v)=>warnings.push(v)});
 quiet.start('home');quiet.send('tests');quiet.stop();await flush();assert.equal(loads,0);
 auth.currentUser={uid:'one'};
 quiet.start('home');quiet.send('tests');await flush();
 assert.equal(loads,1);assert.equal(warnings.length,1);
 const calls=[];let resolveImport;
 const reporter=make({},auth,()=>new Promise(resolve=>{resolveImport=resolve;}),{warn:()=>{}});
 reporter.start('home');
 auth.currentUser={uid:'two'};reporter.stop();reporter.start('qbank');reporter.send('tests');
 resolveImport({createUsageReporter:()=>({start:p=>calls.push(['start',p]),send:p=>calls.push(['send',p]),stop:()=>calls.push(['stop'])})});
 await flush();
 assert.deepEqual(calls,[['stop'],['start','qbank'],['send','tests']]);
 // A sign-out and sign-in to the same UID is also a new session.
 calls.length=0;auth.currentUser={uid:'same'};
 const again=make({},auth,()=>new Promise(resolve=>{resolveImport=resolve;}),{warn:()=>{}});
 again.start('home');again.send('old');auth.currentUser=null;again.stop();
 auth.currentUser={uid:'same'};again.start('qbank');again.send('tests');
 resolveImport({createUsageReporter:()=>({start:p=>calls.push(['start',p]),send:p=>calls.push(['send',p]),stop:()=>calls.push(['stop'])})});
 await flush();
 assert.deepEqual(calls,[['stop'],['start','qbank'],['send','tests']]);
});

test('admin usage module starts, verifies admin access and renders its dashboard',async()=>{
 const html=await source('admin-usage.html');
 const script=html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
 // Parse the real inline module while replacing external imports with synthetic SDK stubs.
 const temp=await mkdtemp(join(tmpdir(),'medpyq-admin-usage-'));
 try{
  const modulePath=join(temp,'admin-usage.mjs');
  await writeFile(modulePath,script);
  const checked=spawnSync(process.execPath,['--check',modulePath],{encoding:'utf8'});
  assert.equal(checked.status,0,checked.stderr);
 }finally{await rm(temp,{recursive:true,force:true});}
 const fixture={summary:{users:1,active:1,newRegistrations:1,attempts:2,correct:1},from:'2027-01-01',to:'2027-01-01',hourly:Array(24).fill(0),users:[{name:'Test <Student>',email:'test@example.test',account:'Free',firstSeen:1,lastSeen:2,page:'qbank',attempts:2,correct:1,activeMinutes:3}]};
 function start(admin,fail=false,enhanced=false){
  const fields=new Map(),document={body:{innerHTML:''},getElementById(id){if(!fields.has(id))fields.set(id,{value:'',textContent:'',innerHTML:'',disabled:false,setAttribute(){}});return fields.get(id);}};
  const auth={currentUser:{admin}};let calls=0,verify,verifyError;
  const run=new Function('document','initializeApp','getAuth','onAuthStateChanged','getFunctions','httpsCallable','isAdminUser',script.replace(/^import .*;$/gm,''));
  run(document,()=>({}),()=>auth,(_auth,cb,error)=>{verify=cb;verifyError=error;},()=>({}),(_functions,name)=>{assert.equal(name,'getAdminUsageDashboard');return async range=>{calls++;assert.match(range.from,/^\d{4}-\d{2}-\d{2}$/);assert.match(range.to,/^\d{4}-\d{2}-\d{2}$/);if(fail)throw Error('Dashboard unavailable');return {data:enhanced?{...fixture,analytics:{daily:[{date:"2027-01-01",activeUsers:1,newActiveAccounts:1,hourly:Array(24).fill(1)}],returningUsers:0,examTotals:{"neet-pg":{attempts:2,correct:1}}}}:fixture};};},u=>u?.admin===true);
  return {document,verify,verifyError,auth,calls:()=>calls};
 }
 const allowed=start(true);allowed.verify(allowed.auth.currentUser);await flush();
 assert.equal(allowed.calls(),1);
 assert.equal(allowed.document.getElementById('users').textContent,'1');
 assert.match(allowed.document.getElementById('rows').innerHTML,/Test &lt;Student&gt;/);
 assert.match(allowed.document.getElementById('rows').innerHTML,/>QBank</);
 assert.equal(allowed.document.getElementById('analytics-health').textContent,'Backend update required');
 const enhanced=start(true,false,true);enhanced.verify(enhanced.auth.currentUser);await flush();
 assert.equal(enhanced.document.getElementById('analytics-health').textContent,'Available');
 assert.match(enhanced.document.getElementById('exam-activity').innerHTML,/NEET-PG/);
 assert.match(enhanced.document.getElementById('exam-accuracy').innerHTML,/50%/);
 assert.match(enhanced.document.getElementById('heatmap').innerHTML,/2027-01-01/);
 enhanced.document.getElementById('account-filter').value='Plus';
 enhanced.document.getElementById('account-filter').onchange();
 assert.equal(enhanced.document.getElementById('export').disabled,true);
 assert.match(enhanced.document.getElementById('rows').innerHTML,/No matching activity/);
 enhanced.document.getElementById('tab-growth').onclick();
 assert.equal(enhanced.document.getElementById('view-overview').hidden,true);
 assert.equal(enhanced.document.getElementById('view-growth').hidden,false);

 const denied=start(false);denied.verify(denied.auth.currentUser);await flush();
 assert.equal(denied.calls(),0);assert.match(denied.document.body.innerHTML,/Administrator access required/);
 const unavailable=start(true,true);unavailable.verify(unavailable.auth.currentUser);await flush();
 assert.match(unavailable.document.getElementById('status').textContent,/Dashboard unavailable/);
 assert.match(unavailable.document.getElementById('rows').innerHTML,/Try Refresh/);
 const verifyFailed=start(true);verifyFailed.verifyError(Error('Network unavailable'));
 assert.equal(verifyFailed.calls(),0);assert.match(verifyFailed.document.getElementById('rows').innerHTML,/could not be verified/);
});

test('isolated usage preparation ships exactly two callables without configuration secrets',async()=>{
 const temp=await mkdtemp(join(tmpdir(),'medpyq-usage-only-'));
 try{
  const script=new URL('./usage-prepare.mjs',import.meta.url);
  const prepare=spawnSync(process.execPath,[script.pathname,temp],{encoding:'utf8'});
  assert.equal(prepare.status,0,prepare.stderr);
  const code=await readFile(join(temp,'functions','index.js'),'utf8');
  assert.deepEqual([...code.matchAll(/^exports\.(\w+)\s*=/gm)].map(m=>m[1]),['recordUsageActivity','getAdminUsageDashboard']);
  assert.doesNotMatch(code,/defineSecret|MEDPYQ_PAPER_AI_KEY|RAZORPAY/);
  assert.match(code,/isPaymentAdmin\(request.auth\)/);
  assert.match(code,/summarizeDays/);
  const check=spawnSync(process.execPath,['--check',join(temp,'functions','index.js')],{encoding:'utf8'});
  assert.equal(check.status,0,check.stderr);
  assert.equal(spawnSync(process.execPath,[script.pathname,temp],{encoding:'utf8'}).status,1);
 }finally{await rm(temp,{recursive:true,force:true});}
});
