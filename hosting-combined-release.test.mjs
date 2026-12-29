import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,copyFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
test('Hosting pins local Combined Study modules to one release; source files and remote SDK imports remain unchanged',async()=>{
 const temp=await mkdtemp(join(tmpdir(),'medpyq-hosting-test-'));
 try{
  const script=await readFile(new URL('./hosting-prepare.mjs',import.meta.url),'utf8');
  const names=[...script.match(/const clientFiles = \[([\s\S]*?)\];/)[1].matchAll(/"([^"]+)"/g)].map(m=>m[1]);
  await writeFile(join(temp,'hosting-prepare.mjs'),script);
  for(const name of names)await writeFile(join(temp,name),'');
  const page='<script>import("./combined-study-page.mjs?v=old")</script>';
  const module="import {refreshCounts} from './curriculum-ui.mjs';\nimport 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';\n";
  await writeFile(join(temp,'combined-study.html'),page);await writeFile(join(temp,'combined-study-page.mjs'),module);
  const first=execFileSync(process.execPath,[join(temp,'hosting-prepare.mjs')],{encoding:'utf8'});
  const release=first.match(/Combined Study release: ([0-9a-f]{16})/)[1];
  const built=await readFile(join(temp,'hosting-dist','combined-study.html'),'utf8');assert.ok(built.includes('?v='+release));assert.ok(!built.includes('?v=old'));
  const builtModule=await readFile(join(temp,'hosting-dist','combined-study-page.mjs'),'utf8');assert.ok(builtModule.includes('curriculum-ui.mjs?v='+release));assert.ok(builtModule.includes('https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js'));
  assert.equal(await readFile(join(temp,'combined-study.html'),'utf8'),page);
  await writeFile(join(temp,'curriculum-ui.mjs'),'// next release');
  const second=execFileSync(process.execPath,[join(temp,'hosting-prepare.mjs')],{encoding:'utf8'});
  assert.notEqual(second.match(/Combined Study release: ([0-9a-f]{16})/)[1],release);
 }finally{await rm(temp,{recursive:true,force:true});}
});
