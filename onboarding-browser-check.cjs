const {chromium}=require('playwright');
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const root=process.cwd();
(async()=>{
const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.MEDPYQ_CHROMIUM?{executablePath:process.env.MEDPYQ_CHROMIUM}:{})});
const ctx=await browser.newContext({viewport:{width:360,height:740}});
const page=await ctx.newPage();
const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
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
const read=p=>{window.__reads.push(p);if(Object.hasOwn(window.__writes,p))return window.__writes[p];if(p.endsWith('/profile/accountDetails'))return JSON.parse(localStorage.getItem('test-profile:'+p)||'null');if(p==='users/fixture-admin/combined_progress')return {resume:{selection:{subject:'anatomy',sources:['prof:deoghar','neet-pg'],chapters:['Upper limb']}}};if(p==='public_fmge_catalog')return {updatedAt:Date.now(),papers:Object.fromEntries(['january-2026','july-2025','january-2025','july-2024','january-2024','july-2023','january-2023','july-2022'].flatMap((s,i)=>[1,2].map(part=>['fmge-'+s+'-part-'+part,i===0?(part===1?150:75):0])))};if(p==='users/paid/solved/neet-pg')return {cfm:{a:{correct:true},b:{correct:false},c:{state:'read'}},pathology:{d:{correct:true}}};if(p==='users/paid/testHistory')return {TEST_demo:{testFile:'neet-pg-2025-test.json',exam:'neet-pg',title:'NEET PG 2025',score:3,maxScore:800,accuracy:50,correct:1,wrong:1,skipped:198,answers:{0:{ans:'A'}},date:'27 Dec 2026'}};if(p==='users/paid/accessLevel')return 'pro';if(p==='users/paid/planExpiry')return Date.now()+86400000;return null};
const snap=v=>({val:()=>v,exists:()=>v!=null,forEach:()=>{}});
export const get=async r=>snap(read(r.path));
export const set=async(r,v)=>{window.__writes[r.path]=v;if(r.path.endsWith('/profile/accountDetails'))localStorage.setItem('test-profile:'+r.path,JSON.stringify(v));};
export const update=async(r,v)=>set(r,{...(read(r.path)||{}),...v});
export const onValue=(r,cb)=>{if(r.path.includes('active_sessions'))setTimeout(()=>cb(snap(window.__writes[r.path])),5);return ()=>{};};
export const runTransaction=async()=>{throw Error('Not used in fixture')};
export const query=r=>r;
export const orderByKey=()=>null,orderByChild=()=>null,equalTo=()=>null,startAt=()=>null,limitToFirst=()=>null,limitToLast=()=>null;
`;
await page.route('**/*',async route=>{
 const u=new URL(route.request().url());
 if(u.hostname==='medpyq.test'){let p=path.join(root,u.pathname==='/'?'index.html':u.pathname.slice(1));if(fs.existsSync(p)&&fs.statSync(p).isFile())return route.fulfill({body:fs.readFileSync(p),contentType:p.endsWith('.mjs')||p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'text/html'});return route.fulfill({status:404,body:''})}
 // The real app uses Font Awesome CDN CSS for icon geometry. Keep the offline
 // fixture clickable without downloading any third-party assets.
 if(u.pathname.includes('/font-awesome/')&&u.pathname.endsWith('.css'))return route.fulfill({body:'.fas,.far,.fa-solid,.fa-regular{display:inline-block;width:1em;height:1em;text-align:center}',contentType:'text/css'});
 let body='';
 if(u.pathname.endsWith('firebase-app.js'))body='export const initializeApp=()=>({});export const getApps=()=>[];export const deleteApp=async()=>{};';
 else if(u.pathname.endsWith('firebase-auth.js'))body=authStub;
 else if(u.pathname.endsWith('firebase-database.js'))body=dbStub;
 else if(u.pathname.endsWith('firebase-analytics.js'))body='export const isSupported=async()=>false;';
 else if(u.pathname.endsWith('firebase-functions.js'))body='export const getFunctions=()=>({});export const httpsCallable=()=>async()=>{throw Error("Payment calls are disabled in browser tests")};';
 else return route.fulfill({status:200,body:'',contentType:'text/plain'});
 return route.fulfill({body,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'}});
});
await page.goto('https://medpyq.test/');
await page.waitForFunction(()=>window.authApp&&window.isUserPro===false);
assert.equal(await page.locator('#view-home').isVisible(),true);
assert.equal(await page.locator('#auth-overlay').isVisible(),false);
assert.equal(await page.evaluate(()=>window.__reads.some(s=>/^(public_qotd|question_banks|users)\//.test(s))),false);
assert.equal(requests.some(u=>u.includes('onboarding-visual')),false);
await page.locator('.nav-item').filter({hasText:'Tests'}).click();
await page.getByRole('heading',{name:'NEET PG Test Series'}).waitFor();
assert.equal(await page.locator('#test-demo-slot').getByRole('button',{name:'Create free account',exact:true}).isVisible(),true);
await page.locator('#test-search').fill('2024');
assert.equal(await page.locator('#dynamic-test-list .test-card').count(),2);
assert.equal(await page.getByRole('button',{name:'Unlock with Pro',exact:true}).count(),2);
await page.locator('#test-year-filter').selectOption('2025');
assert.equal(await page.getByText('No papers match your filters.').isVisible(),true);
assert.equal(await page.evaluate(()=>window.__reads.some(s=>/^(public_qotd|question_banks|users)\//.test(s))),false);
await page.locator('.nav-item').filter({hasText:'Home'}).click();
await page.getByRole('button',{name:'Take a quick app tour'}).click();
await page.locator('#tour-preview [data-tour-tap]').waitFor();
await page.keyboard.press('Escape');
assert.equal(await page.locator('#medpyq-tour').isVisible(),false);
assert.equal(await page.evaluate(()=>Object.keys(window.__writes).length),0);
await page.getByRole('button',{name:'Account / sign in'}).click();
await page.getByRole('heading',{name:'Sign in to continue'}).waitFor();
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
await page.reload();await page.waitForFunction(()=>!document.body.hasAttribute('data-auth-gate'));
assert.equal(await page.locator('#medpyq-tour').isVisible(),false);
await page.evaluate(()=>window.replayMedpyqTour());await page.locator('#medpyq-tour[open]').waitFor();await page.keyboard.press('Escape');
// Exercise private profile persistence and checkout prefill without calling a payment API.
await page.getByRole('button',{name:'Account / sign in'}).click();
await page.locator('#edit-personal:enabled').waitFor();
assert.equal(await page.locator('#auth-box-content').evaluate(el=>Math.abs(el.getBoundingClientRect().width-innerWidth)<2&&Math.abs(el.getBoundingClientRect().height-innerHeight)<2),true);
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
assert.equal(await page.locator('#checkout-total').innerText(),'₹99');
await page.locator('.plan-card').filter({hasText:'1 Month'}).click();
assert.equal(await page.locator('#checkout-total').innerText(),'₹29');
await page.locator('#checkout-edit').click();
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
await page.getByRole('heading',{name:'Sign in to continue'}).waitFor();
await page.locator('#auth-email').fill('paid@example.com');await page.locator('#auth-pass').fill('not-a-real-password');await page.getByRole('button',{name:'Sign In',exact:true}).click();
await page.locator('#medpyq-tour[open]').waitFor();assert.equal(await page.evaluate(()=>window.isUserPro),true);
assert.equal(await page.locator('#medpyq-tour').evaluate(el=>el.getBoundingClientRect().width<=innerWidth),true);
await page.locator('#tour-preview [data-tour-tap]').waitFor();
await page.keyboard.press('Escape');
await page.locator('.nav-item').filter({hasText:'Tests'}).click();
await page.getByRole('button',{name:'Start test',exact:true}).first().waitFor();
assert.equal(await page.getByRole('button',{name:'Unlock with Pro',exact:true}).count(),0);
await page.locator('.nav-item').filter({hasText:'Analysis'}).click();
await page.getByRole('heading',{name:'Subject-wise accuracy'}).waitFor();
assert.match(await page.locator('#analytics-qbank').innerText(),/Questions attempted\s*3/); 
assert.match(await page.locator('#analytics-qbank').innerText(),/Limited practice data/);
await page.getByRole('button',{name:'Tests',exact:true}).click();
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
await page.evaluate(()=>localStorage.setItem('fakeUser',JSON.stringify({uid:'fixture-admin',email:'educateindiainstitute@gmail.com',emailVerified:true,displayName:'Fixture Admin'})));
await page.goto('https://medpyq.test/combined-study.html');
await page.getByRole('heading',{name:'One subject. Multiple exams.'}).waitFor();
assert.equal(await page.locator('#subjects .subject').count(),19);
assert.equal(await page.locator('#resume-title').innerText(),'Anatomy');
assert.match(await page.locator('#resume-detail').innerText(),/Upper limb/);
await page.getByRole('searchbox',{name:'Search combined study subjects'}).fill('pathology');
assert.equal(await page.locator('#subjects .subject').count(),1);
assert.equal(await page.getByRole('button',{name:'Pathology',exact:true}).isVisible(),true);
assert.equal(await page.evaluate(()=>window.__reads.some(p=>p.startsWith('question_banks/'))),false);
assert.deepEqual(errors,[]);
console.log('PASS: guest exploration and dismissible login, no guest private reads/writes, free/paid walkthrough, profile save, checkout prefill and edits, logout; no script errors');
await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
