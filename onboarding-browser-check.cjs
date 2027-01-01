const {chromium}=require('playwright');
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const root=process.cwd();
require('node:child_process').execFileSync(process.execPath,['--test','growth-share.test.mjs'],{cwd:root,stdio:'inherit'});
(async()=>{
const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.MEDPYQ_CHROMIUM?{executablePath:process.env.MEDPYQ_CHROMIUM}:{})});
const ctx=await browser.newContext({viewport:{width:360,height:740}});
const page=await ctx.newPage();
const errors=[],requests=[];let usageModuleUnavailable=false;page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
await page.addInitScript(()=>{Object.defineProperty(Notification,'permission',{value:'denied'});window.__reads=[];window.__writes={};});
const authStub=`
const current=()=>{try{return JSON.parse(localStorage.getItem('fakeUser'))}catch{return null}};
const auth={currentUser:current(),handlers:[]};
export const getAuth=()=>auth;
export function onAuthStateChanged(a,cb){a.handlers.push(cb);setTimeout(()=>cb(a.currentUser),5);return ()=>{};}
function change(u){auth.currentUser=u;localStorage.setItem('fakeUser',JSON.stringify(u));for(const cb of auth.handlers)setTimeout(()=>cb(u),0);}
export async function signInWithEmailAndPassword(a,e,p){change({uid:e.startsWith('paid')?'paid':'free',email:e,displayName:'Test',emailVerified:true});return {user:a.currentUser};}
export async function createUserWithEmailAndPassword(a,e,p){return signInWithEmailAndPassword(a,e,p)}
export async function signOut(){change(null)}
export async function sendPasswordResetEmail(){}
export async function sendEmailVerification(){}
export const inMemoryPersistence={};export async function setPersistence(){};export async function signInWithCustomToken(){throw Error('Not used in fixture')};
export async function updateProfile(u,p){Object.assign(u,p);localStorage.setItem('fakeUser',JSON.stringify(u));}
`;
const dbStub=`
export const getDatabase=()=>({});
export const ref=(db,path='')=>({path});
const read=p=>{window.__reads.push(p);if(Object.hasOwn(window.__writes,p))return window.__writes[p];if(p.endsWith('/profile/accountDetails'))return JSON.parse(localStorage.getItem('test-profile:'+p)||'null');if(p==='users/fixture-admin/combined_progress')return {resume:{selection:{subject:'anatomy',sources:['prof:deoghar','neet-pg'],chapters:['Upper limb']}}};if(p==='public_fmge_catalog')return {updatedAt:Date.now(),papers:Object.fromEntries(['january-2026','july-2025','january-2025','july-2024','january-2024','july-2023','january-2023','july-2022'].flatMap((s,i)=>[1,2].map(part=>['fmge-'+s+'-part-'+part,i===0?(part===1?150:75):0])))};if(p==='users/paid/solved/neet-pg')return {cfm:{a:{correct:true},b:{correct:false},c:{state:'read'}},pathology:{d:{correct:true}}};if(p==='users/paid/testHistory')return {TEST_demo:{testFile:'neet-pg-2025-test.json',exam:'neet-pg',title:'NEET PG 2025',score:3,maxScore:800,accuracy:50,correct:1,wrong:1,skipped:198,answers:{0:{ans:'A'}},date:'27 Dec 2026'}};if(p==='protected_test_papers/neet-pg/neet-pg-2025-test'){const questions=Array.from({length:200},(_,i)=>({q:'fixture-'+(i+1),stem:'Fixture question '+(i+1),options:['Option A','Option B'],ans_key:'A',subject:'anatomy',explanation:'Fixture explanation'}));return {file:'neet-pg-2025-test.json',count:200,payload:JSON.stringify(questions)}};if(p==='users/paid/testHistory/TEST_demo')return {testFile:'neet-pg-2025-test.json',answers:{0:{ans:'A'},1:{ans:'B'}},score:3};if(p==='users/paid/bookmarks')return {'fixture-2':{exam:'neet-pg',subject:'anatomy'},'fixture-5':{exam:'neet-pg',subject:'anatomy'},'fixture-6':{exam:'inicet',subject:'anatomy'}};if(p==='question_banks/neet-pg/anatomy')return {'1':{q:'N701',stem:'Fixture toolbar question',options:['A','B'],ans_key:'A',explanation:'Fixture explanation',topic:'Upper limb',year:'2025'},'2':{q:'N702',stem:'Fixture second question',options:['A','B'],ans_key:'A',explanation:'Fixture explanation',topic:'Upper limb',year:'2025'}};if(p==='question_banks/neet-pg/medicine')return {'1':{q:'fixture-daily',stem:'Fixture daily question',options:['A','B'],ans_key:'A',explanation:'Fixture daily explanation'}};if(p==='users/paid/accessLevel')return 'pro';if(p==='users/paid/planExpiry')return Date.now()+86400000;return null};
const snap=v=>({val:()=>v,exists:()=>v!=null,forEach:()=>{}});
export const get=async r=>{if(r.path.startsWith('public_qotd/neet-pg/')&&JSON.parse(localStorage.getItem('fakeUser')||'null')?.uid==='paid'){window.__reads.push(r.path);throw Object.assign(Error('Permission denied'),{code:'PERMISSION_DENIED'});}if(localStorage.getItem('slowMembership')&&r.path.endsWith('/accessLevel'))await new Promise(resolve=>setTimeout(resolve,500));return snap(read(r.path));};
export const set=async(r,v)=>{window.__writes[r.path]=v;if(r.path.endsWith('/profile/accountDetails'))localStorage.setItem('test-profile:'+r.path,JSON.stringify(v));};
export const update=async(r,v)=>set(r,{...(read(r.path)||{}),...v});
export const onValue=(r,cb)=>{if(r.path.includes('active_sessions'))setTimeout(()=>cb(snap(window.__writes[r.path])),5);return ()=>{};};
export const runTransaction=async()=>{throw Error('Not used in fixture')};
export const query=r=>r;
export const orderByKey=()=>null,orderByChild=()=>null,equalTo=()=>null,startAt=()=>null,limitToFirst=()=>null,limitToLast=()=>null;
`;
await page.route('**/*',async route=>{
 const u=new URL(route.request().url());
 if(u.hostname==='medpyq.test'&&u.pathname==='/usage-client.mjs'&&usageModuleUnavailable)return route.fulfill({status:404,body:'',contentType:'text/javascript'});
 if(u.hostname==='medpyq.test'){let p=path.join(root,u.pathname==='/'?'index.html':u.pathname.slice(1));if(fs.existsSync(p)&&fs.statSync(p).isFile())return route.fulfill({body:fs.readFileSync(p),contentType:p.endsWith('.mjs')||p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.png')?'image/png':p.endsWith('.ico')?'image/x-icon':'text/html'});return route.fulfill({status:404,body:''})}
 // The real app uses Font Awesome CDN CSS for icon geometry. Keep the offline
 // fixture clickable without downloading any third-party assets.
 if(u.pathname.includes('/font-awesome/')&&u.pathname.endsWith('.css'))return route.fulfill({body:'.fas,.far,.fa-solid,.fa-regular{display:inline-block;width:1em;height:1em;text-align:center}',contentType:'text/css'});
 let body='';
 if(u.pathname.endsWith('firebase-app.js'))body='export const initializeApp=()=>({});export const getApps=()=>[];export const deleteApp=async()=>{};';
 else if(u.pathname.endsWith('firebase-auth.js'))body=authStub;
 else if(u.pathname.endsWith('firebase-database.js'))body=dbStub;
 else if(u.pathname.endsWith('firebase-analytics.js'))body='export const isSupported=async()=>false;';
 else if(u.pathname.endsWith('firebase-functions.js'))body='export const getFunctions=()=>({});export const httpsCallable=(_functions,name)=>async({from,to}={})=>{if(name!=="getAdminUsageDashboard")throw Error("Payment calls are disabled in browser tests");return {data:{from,to,summary:{users:2,active:1,newRegistrations:1,attempts:6,correct:4},hourly:Array(24).fill(1),analytics:{daily:[{date:from,activeUsers:2,newActiveAccounts:1,hourly:Array(24).fill(1)}],returningUsers:0,examTotals:{"neet-pg":{attempts:6,correct:4}}},users:[{name:"Synthetic Student",email:"fixture@example.test",account:"Free",firstSeen:1,lastSeen:2,page:"qbank",attempts:6,correct:4,activeMinutes:2}]}};};';
 else return route.fulfill({status:200,body:'',contentType:'text/plain'});
 return route.fulfill({body,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'}});
});
await page.goto('https://medpyq.test/');
assert.equal(await page.locator('head link[rel="icon"]').getAttribute('href'),'/favicon.png');
const icon=fs.readFileSync(path.join(root,'favicon.png'));
assert.equal(icon.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
assert.equal(icon.readUInt32BE(16),192);assert.equal(icon.readUInt32BE(20),192);
assert.ok(fs.readFileSync(path.join(root,'favicon.ico')).length>0);

await page.waitForFunction(()=>window.authApp&&window.isUserPro===false);
assert.equal(await page.locator('#view-home').isVisible(),true);
assert.equal(await page.locator('#auth-overlay').isVisible(),false);
assert.equal(await page.evaluate(()=>window.__reads.some(s=>/^(public_qotd|question_banks|users)\//.test(s))),false);
assert.equal(requests.some(u=>u.includes('onboarding-visual')),false);
 // The minimal drawer has one exam trigger, keeps options out of the closed
 // accessibility tree, and switches via the existing exam workflow.
 const drawer=page.locator('#app-sidebar');
 assert.equal(await drawer.isVisible(),false);
 await page.locator('.app-header .fa-bars').click();
 assert.equal(await drawer.isVisible(),true);
 assert.equal(await drawer.getByRole('button',{name:'Close menu'}).isVisible(),true);
 assert.equal(await drawer.locator('#sidebar-exam-text').innerText(),'NEET-PG');
 assert.equal(await drawer.getByRole('button',{name:'FMGE',exact:true}).isVisible(),false);
 await drawer.locator('#sidebar-exam-picker summary').click();
 assert.equal(await drawer.getByRole('button',{name:'FMGE',exact:true}).isVisible(),true);
 await drawer.getByRole('button',{name:'FMGE',exact:true}).click();
 assert.equal(await drawer.isVisible(),false);
 assert.equal(await page.locator('#header-dropdown-text').innerText(),'FMGE');
 await page.locator('.app-header .fa-bars').click();
 assert.equal(await drawer.locator('#sidebar-exam-text').innerText(),'FMGE');
 await drawer.locator('#sidebar-exam-picker summary').click();
 await drawer.getByRole('button',{name:'NEET-PG',exact:true}).click();
 assert.equal(await page.locator('#header-dropdown-text').innerText(),'NEET-PG');
 await page.locator('.app-header .fa-bars').click();
 await drawer.getByRole('button',{name:'Close menu'}).click();
 assert.equal(await drawer.isVisible(),false);
await page.locator('.nav-item').filter({hasText:'Tests'}).click();
await page.getByRole('heading',{name:'NEET PG Test Series'}).waitFor();
assert.equal(await page.locator('#test-demo-slot').getByRole('button',{name:'Create free account',exact:true}).isVisible(),true);
await page.locator('#test-search').fill('2024');
assert.equal(await page.locator('#dynamic-test-list .test-card').count(),2);
assert.equal(await page.getByRole('button',{name:'Unlock with Pro',exact:true}).count(),2);
await page.getByRole('button',{name:'Filter test papers by year: All years'}).click();await page.getByRole('option',{name:'2025',exact:true}).click();
assert.equal(await page.getByText('No papers match your filters.').isVisible(),true);
assert.equal(await page.evaluate(()=>window.__reads.some(s=>/^(public_qotd|question_banks|users)\//.test(s))),false);
await page.locator('.nav-item').filter({hasText:'Home'}).click();
await page.getByRole('button',{name:'Take a quick app tour'}).click();
await page.locator('#tour-preview [data-tour-tap]').waitFor();
await page.keyboard.press('Escape');
assert.equal(await page.locator('#medpyq-tour').isVisible(),false);
assert.equal(await page.evaluate(()=>Object.keys(window.__writes).length),0);
await page.getByRole('button',{name:'Account / sign in'}).click();
await page.getByRole('heading',{name:'Welcome back'}).waitFor();
assert.equal(await page.locator('#auth-box-content').getByText('Cancel',{exact:true}).count(),1);
await page.getByRole('button',{name:'Cancel',exact:true}).click();
assert.equal(await page.locator('#auth-overlay').isVisible(),false);
await page.getByRole('button',{name:'Account / sign in'}).click();
await page.locator('#auth-email').fill('free@example.com');await page.locator('#auth-pass').fill('not-a-real-password');await page.getByRole('button',{name:'Sign In',exact:true}).click();
await page.locator('#medpyq-tour[open]').waitFor();
assert.equal(await page.locator('body').getAttribute('data-auth-gate'),null);
assert.equal(await page.evaluate(()=>window.isUserPro),false);
await page.locator('#tour-preview [data-tour-tap]').waitFor();
assert.equal(requests.filter(u=>u.includes('onboarding-visual.mjs')).length,1);
await page.locator('#tour-preview [data-tour-tap]').click();
assert.match(await page.locator('#tour-body').innerText(),/Try FMGE/);
await page.locator('#tour-preview [data-tour-tap]').click();
assert.match(await page.locator('#tour-preview').innerText(),/Exam switched to FMGE/);
await page.getByRole('button',{name:'Next feature',exact:true}).click();
assert.equal(await page.locator('#tour-title').innerText(),'Question of the Day');
await page.locator('#tour-preview [data-tour-tap]').click();
await page.locator('#tour-preview [data-tour-tap]').click();
assert.match(await page.locator('#tour-preview').innerText(),/four chambers/);
let clicked=4;
for(let feature=1;feature<12;feature++){
 const next=page.locator('#tour-next');
 while(await page.locator('#tour-preview [data-tour-tap]').count()){
  assert.equal(await page.locator('#tour-preview [data-tour-tap]').count(),1);
  await page.locator('#tour-preview [data-tour-tap]').click();
  assert.ok(++clicked<80);
 }
 if(feature<11)await next.click();
}
assert.ok(clicked>35);
assert.equal(await page.evaluate(()=>Object.keys(window.__writes).some(s=>/(solved|testHistory|bookmarks|payment_orders)/.test(s))),false);
await page.getByRole('button',{name:'Finish',exact:true}).click();
await page.waitForFunction(()=>window.__writes['users/free/preferences/onboardingV2']?.completed);
assert.equal(await page.locator('#medpyq-tour').isVisible(),false);
await page.evaluate(()=>localStorage.setItem('slowMembership','1'));await page.reload();await page.waitForFunction(()=>window.authApp&&window.isUserPro===null);assert.equal(await page.locator('#view-home').isVisible(),true);assert.equal(await page.locator('#auth-overlay').isVisible(),false);await page.waitForFunction(()=>window.isUserPro===false);await page.evaluate(()=>localStorage.removeItem('slowMembership'));
assert.equal(await page.locator('#medpyq-tour').isVisible(),false);
await page.evaluate(()=>window.replayMedpyqTour());await page.locator('#medpyq-tour[open]').waitFor();await page.keyboard.press('Escape');
// Exercise private profile persistence and checkout prefill without calling a payment API.
await page.getByRole('button',{name:'Account / sign in'}).click();
await page.locator('#edit-personal:enabled').waitFor();
assert.equal(await page.locator('#auth-box-content').evaluate(el=>Math.abs(el.getBoundingClientRect().width-innerWidth)<2&&Math.abs(el.getBoundingClientRect().height-innerHeight)<2),true);
await page.setViewportSize({width:1200,height:800});
const tabletProfile=await page.locator('#auth-box-content').evaluate(el=>{
 const profile=el.getBoundingClientRect(),personal=el.querySelector('#edit-personal').closest('.account-card').getBoundingClientRect(),education=el.querySelector('#edit-study').closest('.account-card').getBoundingClientRect();
 return {wide:profile.width>=innerWidth*.95,columns:Math.abs(personal.top-education.top)<2&&education.left>personal.right,overflow:el.scrollWidth>el.clientWidth+1};
});
assert.deepEqual(tabletProfile,{wide:true,columns:true,overflow:false});
await page.setViewportSize({width:360,height:740});
await page.locator('#edit-personal').click();
await page.locator('#profile-save:enabled').waitFor();
await page.locator('#profile-name').fill('Test Student');
await page.locator('#profile-phone').fill('+91 9999999999');
await page.locator('#profile-city').fill('Delhi');
await page.locator('#profile-country-toggle').click();
await page.getByRole('searchbox',{name:'Search countries'}).fill('India');
await page.getByRole('option',{name:'India',exact:true}).click();
assert.equal(await page.locator('#profile-email').getAttribute('readonly'),'');
await page.locator('#profile-save').click();
await page.getByText('Profile saved. Checkout will use these details.',{exact:true}).waitFor();
assert.equal(await page.locator('#account-sheet').isVisible(),false);
await page.locator('#edit-study').click();
await page.locator('#profile-institution').fill('Test Medical College');
await page.getByRole('button',{name:'MBBS student',exact:true}).click();
await page.getByRole('button',{name:'NEET-PG',exact:true}).click();
await page.locator('#profile-save').click();
await page.getByText('Study profile saved.',{exact:true}).waitFor();
assert.equal(await page.locator('#profile-summary-exam').innerText(),'NEET-PG');
assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('test-profile:users/free/profile/accountDetails')).fullName),'Test Student');
await page.getByRole('link',{name:'Payment history',exact:true}).click();
await page.locator('#payment-history').waitFor();
assert.equal(await page.locator('#view-country').isVisible(),false);
assert.equal(await page.locator('#view-pricing').isVisible(),false);
await page.getByRole('link',{name:'My Account',exact:true}).click();
await page.locator('#account-dashboard').waitFor();
await page.getByRole('button',{name:'Close account'}).click();
await page.goto('https://medpyq.test/premium.html');
await page.getByText('Saved contact details are ready. You can edit them before paying.',{exact:true}).waitFor();
assert.equal(await page.locator('#view-pricing').isVisible(),true);
assert.equal(await page.locator('#inp-name').inputValue(),'Test Student');
assert.equal(await page.locator('#inp-phone').inputValue(),'+91 9999999999');
assert.equal(await page.locator('#inp-city').inputValue(),'Delhi');
assert.equal(await page.locator('#payment-history').isVisible(),false);
assert.equal(await page.locator('#checkout-contact-editor').isVisible(),false);
assert.match(await page.locator('#checkout-contact-summary').innerText(),/Delhi/);
assert.equal(await page.locator('#checkout-total').innerText(),'₹599');
await page.locator('.plan-card').filter({hasText:'1 Month'}).click();
assert.equal(await page.locator('#checkout-total').innerText(),'₹99');
await page.getByRole('button',{name:'View all plans'}).click();assert.equal(await page.locator('[data-plan-id=in_6m]').isVisible(),true);assert.equal(await page.locator('[data-plan-id=in_2y]').isVisible(),true);assert.equal(await page.locator('[data-plan-id=in_3y]').isVisible(),true);await page.getByRole('button',{name:'Show fewer plans'}).click();await page.locator('#checkout-edit').click();
await page.locator('#inp-city').fill('Patna');
await page.getByRole('button',{name:'Done',exact:true}).click();
assert.match(await page.locator('#checkout-contact-summary').innerText(),/Patna/);
assert.equal(await page.locator('#inp-city').inputValue(),'Patna');
assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('test-profile:users/free/profile/accountDetails')).city),'Delhi');
await page.goto('https://medpyq.test/');
await page.waitForFunction(()=>window.authApp&&window.isUserPro===false&&!document.body.hasAttribute('data-auth-gate'));
await Promise.all([page.waitForNavigation(),page.evaluate(()=>window.authApp.logout())]);
await page.waitForFunction(()=>window.authApp&&window.isUserPro===false&&!document.body.hasAttribute('data-auth-gate'));
assert.equal(await page.locator('#view-home').isVisible(),true);
assert.equal(await page.locator('#auth-overlay').isVisible(),false);
await page.getByRole('button',{name:'Account / sign in'}).click();
await page.getByRole('heading',{name:'Welcome back'}).waitFor();
await page.locator('#auth-email').fill('paid@example.com');await page.locator('#auth-pass').fill('not-a-real-password');await page.getByRole('button',{name:'Sign In',exact:true}).click();
await page.locator('#medpyq-tour[open]').waitFor();assert.equal(await page.evaluate(()=>window.isUserPro),true);
assert.equal(await page.locator('#medpyq-tour').evaluate(el=>el.getBoundingClientRect().width<=innerWidth),true);
await page.locator('#tour-preview [data-tour-tap]').waitFor();
await page.keyboard.press('Escape');
await page.locator('#qotd-stem').filter({hasText:'Fixture daily question'}).waitFor();
assert.equal(await page.locator('#qotd-loading').isVisible(),false);
assert.equal(await page.evaluate(()=>window.__reads.some(p=>p==='question_banks/neet-pg/medicine')),true);
await page.locator('.nav-item').filter({hasText:'Tests'}).click();
await page.getByRole('button',{name:'Start test',exact:true}).first().waitFor();
assert.equal(await page.getByRole('button',{name:'Unlock with Pro',exact:true}).count(),0);
await page.locator('.nav-item').filter({hasText:'Analysis'}).click();
await page.getByRole('heading',{name:'Recommended next steps'}).waitFor();
assert.match(await page.locator('#performance-list .an-metric').filter({hasText:'Unique attempted'}).innerText(),/Unique attempted\s*3/);
assert.equal(await page.locator('#performance-list .an-ring').count(),2);
assert.equal(await page.locator('#performance-list .an-trend-col').count(),6);
for(const width of [360,1200]){
 await page.setViewportSize({width,height:800});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'Analytics layout overflow at '+width);
}
await page.setViewportSize({width:360,height:740});

await page.locator('#performance-list').getByRole('button',{name:'Subjects',exact:true}).click();
await page.getByRole('heading',{name:'Subjects',exact:true}).waitFor();
assert.match(await page.locator('#performance-list').innerText(),/Limited data/);
const sortMenu=page.locator('.an-sort-menu');
await sortMenu.locator('summary').click();
await sortMenu.getByRole('button',{name:'Subject name',exact:true}).waitFor();
assert.equal(await sortMenu.locator('.an-sort-popover').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');
await sortMenu.getByRole('button',{name:'Subject name',exact:true}).click();
assert.match(await sortMenu.locator('summary').innerText(),/Subject name/);
assert.equal(await sortMenu.getAttribute('open'),null);
await sortMenu.locator('summary').click();
await page.keyboard.press('Escape');
assert.equal(await sortMenu.getAttribute('open'),null);
await page.setViewportSize({width:1200,height:800});
assert.equal(await page.locator('#performance-list .an-grid').first().evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),4);
await page.setViewportSize({width:360,height:740});

await page.locator('#performance-list').getByRole('button',{name:'Tests',exact:true}).click();
await page.getByRole('heading',{name:'Test history'}).waitFor();
assert.match(await page.locator('.analytics-history').innerText(),/3 \/ 800/);
assert.equal(await page.getByRole('button',{name:'Review answers'}).isVisible(),true);
await page.locator('.nav-item').filter({hasText:'Tests'}).click();
await page.evaluate(()=>filterExam('FMGE'));
await page.getByRole('heading',{name:'FMGE Test Series'}).waitFor();
await page.locator('.fmge-status.complete').first().waitFor();
assert.equal(await page.locator('#test-fmge-note').isVisible(),false);
assert.match(await page.locator('.test-card').first().innerText(),/150 MCQs/);
assert.match(await page.locator('.test-card').nth(1).innerText(),/75 MCQs/);
assert.equal(await page.getByRole('button',{name:'Coming soon',exact:true}).first().isEnabled(),false);
assert.equal(await page.evaluate(()=>window.__reads.filter(p=>p==='public_fmge_catalog').length),1);
assert.equal(await page.evaluate(()=>window.__reads.some(p=>p==='question_banks/fmge')),false);
// Review the same protected paper with existing QBank bookmarks.
await page.goto('https://medpyq.test/test-engine.html?testFile=neet-pg-2025-test.json&reviewId=TEST_demo');
await page.getByRole('button',{name:'Review bookmarked (2)'}).waitFor();
await page.locator('.stat-card').first().click();
await page.getByRole('button',{name:'Bookmarked (2)',exact:true}).click();
assert.equal(await page.locator('#rev-counter').innerText(),'1 / 2');
assert.match(await page.locator('#rev-deck-area').innerText(),/Fixture question 2/);
await page.locator('#btn-rev-next').click();
assert.match(await page.locator('#rev-deck-area').innerText(),/Fixture question 5/);
await page.reload();
await page.getByRole('button',{name:'Review bookmarked (2)'}).click();
assert.equal(await page.locator('#q-no-display').innerText(),'Question 2');
assert.equal(await page.locator('#bookmark-text').textContent(),'Saved');
assert.equal(await page.locator('#palette-grid .palette-btn').count(),2);
assert.equal(await page.locator('#palette-grid .palette-bookmark').count(),2);
await page.locator('#btn-save-next').click();
assert.equal(await page.locator('#q-no-display').innerText(),'Question 5');
assert.equal(await page.locator('#btn-save-next').isEnabled(),false);
await page.locator('#btn-bookmark').click();
await page.waitForFunction(()=>document.getElementById('review-bookmarked-count').textContent==='(1)');
assert.equal(await page.locator('#q-no-display').innerText(),'Question 2');
await page.locator('#btn-bookmark').click();
await page.waitForFunction(()=>document.getElementById('review-bookmarked-count').textContent==='(0)');
assert.equal(await page.locator('#review-all').getAttribute('aria-pressed'),'true');
assert.equal(await page.locator('#review-bookmarked').isEnabled(),false);
assert.equal(await page.locator('#palette-grid .palette-btn').count(),200);
await page.locator('#btn-bookmark').click();
await page.waitForFunction(()=>document.getElementById('review-bookmarked-count').textContent==='(1)');
assert.equal(await page.locator('#bookmark-text').textContent(),'Saved');
assert.equal(await page.evaluate(()=>Object.keys(window.__writes).some(p=>p.includes('/testHistory/'))),false);
// Real native QBank toolbar: check narrow phones and bookmark round-trip.
await page.goto('https://medpyq.test/viewer.html?exam=NEET-PG&subject=anatomy&qid=N701');
await page.locator('.ud-compact-toolbar').waitFor();
assert.equal(await page.locator('.ud-question-number').textContent(),'Q1');
assert.equal(await page.locator('.ud-ask-ai').textContent(),'Ask AI');
assert.equal(await page.locator('.ud-compact-toolbar .fa-robot').count(),0);
assert.equal(await page.locator('.ud-topic-dims-bar').count(),0);
for(const width of [320,360,390,768]){
 await page.setViewportSize({width,height:740});
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 const metrics=await page.locator('.ud-compact-toolbar').evaluate(el=>{
 const card=el.closest('.ud-card').getBoundingClientRect(),controls=[...el.querySelectorAll('.ud-question-number,.ud-cluster-pill,.ud-toolbar-action')].map(x=>x.getBoundingClientRect());return {inside:controls.every(r=>r.left>=card.left-1&&r.right<=card.right+1),sameHeight:controls.every(r=>Math.abs(r.height-controls[0].height)<1),sameLine:controls.every(r=>Math.abs(r.top-controls[0].top)<1),rects:controls.map(r=>({x:r.x,y:r.y,w:r.width,h:r.height}))};
 });
 assert.equal(metrics.inside,true,'Toolbar outside card at '+width);
 assert.equal(metrics.sameHeight,true,'Mismatched control heights at '+width+': '+JSON.stringify(metrics.rects));
 assert.equal(metrics.sameLine,true,'Wrapped toolbar at '+width+': '+JSON.stringify(metrics.rects));
}
await page.setViewportSize({width:360,height:740});
const bookmark=page.locator('.ud-bookmark-icon');
assert.equal(await bookmark.getAttribute('aria-pressed'),'false');
await bookmark.click();
await page.waitForFunction(()=>document.querySelector('.ud-bookmark-icon')?.getAttribute('aria-pressed')==='true');
assert.equal(await bookmark.textContent(),'');
assert.equal(await page.evaluate(()=>window.__writes['users/paid/bookmarks/N701']?.subject),'anatomy');
page.once('dialog',dialog=>dialog.accept());
await bookmark.click();
await page.waitForFunction(()=>document.querySelector('.ud-bookmark-icon')?.getAttribute('aria-pressed')==='false');
assert.equal(await page.evaluate(()=>window.__writes['users/paid/bookmarks/N701']),null);
await page.evaluate(()=>localStorage.setItem('fakeUser',JSON.stringify({uid:'fixture-admin',email:'educateindiainstitute@gmail.com',emailVerified:true,displayName:'Fixture Admin'})));
await page.goto('https://medpyq.test/combined-study.html');
await page.getByRole('heading',{name:'One subject. Multiple exams.'}).waitFor();
assert.equal(await page.locator('#subjects .subject').count(),19);
assert.equal(await page.locator('#resume-title').innerText(),'Anatomy');
assert.equal(await page.locator('#resume-detail').innerText(),'1 chapter selected');
await page.getByRole('searchbox',{name:'Search combined study subjects'}).fill('pathology');
assert.equal(await page.locator('#subjects .subject').count(),1);
assert.equal(await page.getByRole('button',{name:'Pathology',exact:true}).isVisible(),true);
assert.equal(await page.evaluate(()=>window.__reads.some(p=>p.startsWith('question_banks/'))),false);
assert.deepEqual(errors,[]);
// Admin Intelligence uses synthetic analytics only; verify actual responsive UI and filters.
await page.goto('https://medpyq.test/admin-usage.html');
await page.getByText('Available',{exact:true}).first().count();
await page.waitForFunction(()=>document.getElementById('status')?.getAttribute('data-state')==='ok');
assert.equal(await page.locator('#users').innerText(),'2');
for(const width of [360,1200]){
 await page.setViewportSize({width,height:800});
 for(const tab of ['overview','growth','study','membership','reports','health']){
  await page.locator('#tab-'+tab).click();
  assert.equal(await page.locator('#view-'+tab).isVisible(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'Admin dashboard overflow at '+width+'px in '+tab);
 }
}
await page.locator('#tab-study').click();
assert.match(await page.locator('#exam-activity').innerText(),/NEET-PG/);
await page.locator('#tab-reports').click();
assert.match(await page.locator('#rows').innerText(),/Synthetic Student/);
await page.locator('#account-filter').selectOption('Plus');
assert.equal(await page.locator('#export').isDisabled(),true);
assert.match(await page.locator('#rows').innerText(),/No matching activity/);
await page.setViewportSize({width:360,height:740});
assert.deepEqual(errors,[]);
console.log('PASS: Admin Intelligence responsive sections, real fixture analytics and report filtering');
// Production regression: optional analytics must not prevent a guest from
// opening sign-in or an authenticated student from returning to study.
usageModuleUnavailable=true;
await page.evaluate(()=>localStorage.removeItem('fakeUser'));
await page.goto('https://medpyq.test/');
await page.waitForFunction(()=>window.authApp&&window.isUserPro===false);
assert.equal(await page.locator('#view-home').isVisible(),true);
await page.getByRole('button',{name:'Account / sign in'}).click();
await page.getByRole('heading',{name:'Welcome back'}).waitFor();
await page.locator('#auth-email').fill('free@example.com');
await page.locator('#auth-pass').fill('not-a-real-password');
const usageFailure=page.waitForResponse(r=>new URL(r.url()).pathname==='/usage-client.mjs'&&r.status()===404);
await page.getByRole('button',{name:'Sign In',exact:true}).click();
await usageFailure;
await page.waitForFunction(()=>window.authApp&&window.isUserPro===false&&!document.body.hasAttribute('data-auth-gate'));
assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('fakeUser'))?.uid),'free');
assert.equal(await page.locator('#view-home').isVisible(),true);
assert.deepEqual(errors,[]);
console.log('PASS: optional usage module missing; sign-in and study remain available');
console.log('PASS: guest exploration and dismissible login, no guest private reads/writes, free/paid walkthrough, profile save, checkout prefill and edits, logout; no script errors');
// Render the actual deck header with its production stylesheet, independent of auth.
const layoutPage=await ctx.newPage();
const viewerSource=fs.readFileSync(path.join(root,'viewer.html'),'utf8');
const viewerStyles=[...viewerSource.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(m=>m[1]).join('\n');
const header=viewerSource.match(/<div class='ud-header'>[\s\S]*?(?=<div id='combined-deck-notice')/)[0];
for(const width of [360,1200]){
 await layoutPage.setViewportSize({width,height:800});
 await layoutPage.setContent('<style>'+viewerStyles+'</style>'+header);
 await layoutPage.locator('#combined-back').evaluate(el=>el.hidden=false);
 const layout=await layoutPage.locator('.ud-header').evaluate(el=>{
  const back=el.querySelector('#combined-back').getBoundingClientRect(),filter=el.querySelector('[aria-label="Filters"]').getBoundingClientRect(),title=el.querySelector('.ud-header-center').getBoundingClientRect(),right=el.querySelector('.ud-header-end').getBoundingClientRect();
  return {gap:filter.left-back.right,overlap:filter.right>title.left||title.right>right.left,overflow:el.scrollWidth>el.clientWidth+1};
 });
 assert.ok(layout.gap>=0&&layout.gap<=8);assert.equal(layout.overlap,false);assert.equal(layout.overflow,false);
}
const {PRINT_CSS}=await import('./combined-admin-export.mjs');
await layoutPage.setContent('<style>'+PRINT_CSS+'</style><div class="questions"><div class="question"><img alt="Synthetic diagram" src="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%271000%27 height=%27500%27%3E%3C/svg%3E"></div></div>');
await layoutPage.locator('img').evaluate(el=>el.decode());
const dimensions=await layoutPage.locator('img').evaluate(el=>({width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height}));
assert.ok(dimensions.width>0&&dimensions.width<=46*96/25.4+1&&dimensions.height<=36*96/25.4+1);
assert.ok(Math.abs(dimensions.width/dimensions.height-2)<.02);
await layoutPage.close();
console.log('PASS: tablet profile, grouped deck controls and compact print image dimensions');
await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
