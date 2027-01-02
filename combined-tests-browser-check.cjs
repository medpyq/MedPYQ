'use strict';
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFile}=require('node:fs/promises');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const mock=`
const now=()=>Date.now();
const meta={id:'test1',title:'Hernia sample',subjects:['surgery'],topics:['Hernia'],startAt:Date.now()-60000,endAt:Date.now()+3600000,durationMinutes:15,count:1,marking:{correct:4,incorrect:-1,unattempted:0}};
const base={id:'q1',subject:'surgery',topic:'Hernia',stem:'Practice question',options:['Option one','Option two'],difficulty:'moderate',image:''};
let attempt=null;
export const getFunctions=()=>({});
export const httpsCallable=()=>async ({action,change,questionId,reason,test})=>{
 if(action==='list')return {data:{serverNow:now(),admin:true,tests:[{meta,attempt,status:attempt?.submittedAt?'completed':'active'},{meta:{...meta,id:'future',title:'Upcoming sample',startAt:now()+3600000,endAt:now()+7200000},attempt:null,status:'upcoming'}]}};
 if(action==='publish'){if(test.title==='Rejection fixture')throw Error('Test ID is already used.');return {data:{meta:{title:test.title},serverNow:now()}};}
 if(action==='start')attempt={startedAt:now(),deadline:now()+900000,answers:{},submittedAt:null};
 if(action==='answer')attempt.answers[questionId]={...attempt.answers[questionId],...change};
 if(action==='submit'){attempt.submittedAt=now();attempt.result={score:4,maxScore:4,correct:1,incorrect:0,unattempted:0,accuracy:100,changed:0,topicStats:{t_0:{label:'Hernia',correct:1,incorrect:0,unattempted:0}},subjectStats:{surgery:{correct:1,incorrect:0,unattempted:0}},difficultyStats:{moderate:{correct:1,incorrect:0,unattempted:0}},confidenceStats:{sure:{correct:1,incorrect:0,unattempted:0}}};}
 return {data:{serverNow:now(),meta,attempt,questions:[attempt.submittedAt?{...base,correctAnswer:0,explanation:'Reviewed explanation'}:base]}};
};
`;
(async()=>{
 const server=createServer(async(req,res)=>{const path=new URL(req.url,'http://localhost').pathname;if(!['/combined-tests.html','/combined-tests.mjs','/combined-tests-prompt.mjs','/unified-curriculum.mjs','/combined-curriculum.json','/profs-curriculum.json'].includes(path)){res.writeHead(404).end();return;}try{const body=await readFile(join(__dirname,path.slice(1)));res.writeHead(200,{'Content-Type':path.endsWith('.html')?'text/html':path.endsWith('.json')?'application/json':'text/javascript'}).end(body);}catch{res.writeHead(404).end();}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
  const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  const dialogs=[];page.on('dialog',d=>{dialogs.push(d.message());d.accept();});
  await page.route('https://www.gstatic.com/**',route=>{const url=route.request().url();const body=url.includes('firebase-app.js')?'export const initializeApp=()=>({});':url.includes('firebase-auth.js')?"export const getAuth=()=>({currentUser:{uid:'test'}});export const onAuthStateChanged=(a,cb)=>cb(a.currentUser);":url.includes('firebase-database.js')?"export const getDatabase=()=>({});export const ref=()=>({});export const get=async()=>({val:()=>null});":mock;return route.fulfill({status:200,contentType:'application/javascript',headers:{'Access-Control-Allow-Origin':'*'},body});});
  await page.route('**/combined-study.mjs',route=>route.fulfill({status:200,contentType:'application/javascript',body:"export const SUBJECT_LABELS={surgery:'Surgery',medicine:'Medicine',anatomy:'Anatomy'};"}));
  await page.goto('http://127.0.0.1:'+server.address().port+'/combined-tests.html');
  await page.getByRole('button',{name:'Admin test studio'}).waitFor();
  await page.getByText('Upcoming sample',{exact:true}).first().waitFor();
  await page.getByRole('button',{name:'Admin test studio'}).click();
  await page.locator('#admin-subjects').selectOption('surgery');
  await page.getByRole('button',{name:'Load chapter index'}).click();
  await page.locator('#prompt-chapters input[type=checkbox]').first().waitFor();
  await page.locator('#prompt-chapters input[type=checkbox]').first().check();
  await page.getByRole('button',{name:'Copy test-generation prompt'}).click();
  await page.waitForFunction(()=>document.querySelector('#prompt-output').value.includes('EXACT ALLOCATION'));
  assert.match(await page.locator('#prompt-output').inputValue(),/MEDPYQ COMBINED STUDY/);
  await page.locator('#json').fill(JSON.stringify({questions:[{id:'q1',subject:'surgery',topic:'Hernia',stem:'Original example',options:['A','B'],correctAnswer:'A',explanation:'Explanation'}]}));
  await page.getByRole('button',{name:'Preview import'}).click();
  await page.getByText('1 questions',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.getByRole('button',{name:'Admin test studio'}).click();
  const item={id:'q1',subject:'surgery',topic:'Hernia',stem:'Original example',options:['A','B'],correctAnswer:'A',explanation:'Explanation'};
  const data={testId:'test-import',title:'Rejection fixture',subjects:['surgery'],topics:['Hernia'],startAt:new Date(Date.now()+3600000).toISOString(),endAt:new Date(Date.now()+7200000).toISOString(),durationMinutes:30,marking:{correct:4,incorrect:-1,unattempted:0},totalQuestions:1,questions:[item],generationPlan:[{subject:'surgery',topic:'Hernia',count:1}],imageTarget:10};
  await page.locator('#json').fill('\x60\x60\x60json\n'+JSON.stringify(data)+'\n\x60\x60\x60');
  await page.getByRole('button',{name:'Apply JSON details'}).click();
  await page.getByText(/Optional: you can schedule a text-only test/).waitFor();
  assert.equal(await page.locator('#test-id').inputValue(),'test-import');
  await page.locator('#rights').check();
  await page.getByRole('button',{name:'Schedule test',exact:true}).click();
  await page.locator('#upload-status').getByText('Test ID is already used.').waitFor();
  assert.equal(dialogs.length,1);
  await page.locator('#title').fill('Valid fixture');
  await page.getByRole('button',{name:'Schedule test',exact:true}).click();
  await page.getByText('Scheduled Valid fixture successfully.').waitFor();
  assert.equal(dialogs.length,2);
  await page.getByRole('button',{name:'Start test'}).click();
  await page.getByText('Practice question',{exact:true}).waitFor();
  assert.equal(await page.getByText('Reviewed explanation').count(),0);
  await page.getByRole('button',{name:'A. Option one'}).click();
  await page.waitForFunction(()=>document.querySelector('#exam-status').textContent==='Saved');
  await page.locator('#question select').selectOption('sure');
  await page.waitForFunction(()=>document.querySelector('#exam-status').textContent==='Saved');
  await page.getByRole('button',{name:'Submit test'}).click();
  await page.getByText('Reviewed explanation').waitFor();
  assert.equal(await page.getByText('4 / 4',{exact:true}).count(),1);
  assert.deepEqual(errors,[]);
  console.log('Combined Test mobile browser mock: upload preview, active test, confidence, result and review passed.');
 }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
