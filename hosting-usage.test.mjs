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
