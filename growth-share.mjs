// Public promotion helpers. Never read account, payment, question or progress data.
const BASE='https://medpyq.com/';
const ALLOWED_EXAMS=new Set(['neet-pg','inicet','fmge','upsc-cms']);
const ALLOWED_SUBJECTS=new Set(['anatomy','physiology','pathology','pharmacology','medicine','cfm']);
export function dailyShareURL() {
  const url=new URL(BASE);
  url.searchParams.set('utm_source','medpyq_share');
  url.searchParams.set('utm_medium','referral');
  url.searchParams.set('utm_campaign','daily_quiz');
  return url.href;
}
export function practiceEvent(exam,subject){
  return ALLOWED_EXAMS.has(exam)&&ALLOWED_SUBJECTS.has(subject)?{exam,subject}:null;
}
function event(name,params={}){
  try{if(typeof window.gtag==='function')window.gtag('event',name,params);}catch{}
}
function status(button,message){
  const out=button.parentElement?.querySelector('[data-growth-status]');
  if(out)out.textContent=message;
}
async function shareDaily(button){
  const url=dailyShareURL();
  const text='Try the MedPYQ daily quiz. Practise for NEET PG, INI-CET, FMGE or UPSC CMS.';
  if(typeof navigator.share==='function'){
    try{await navigator.share({title:'MedPYQ daily quiz',text,url});event('share',{method:'native',content_type:'daily_quiz'});status(button,'Shared');return;}
    catch(err){if(err?.name==='AbortError')return;}
  }
  try{await navigator.clipboard.writeText(text+' '+url);event('share',{method:'copy',content_type:'daily_quiz'});status(button,'Link copied');}
  catch{status(button,'Copy this link: '+url);}
}
export function dayLabel(date=new Date()){
  return new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric'}).format(date);
}
function saveDaily(button){
  // A generic invitation only: never copy a question, answer, score or user identity.
  try{
    const c=document.createElement('canvas');c.width=1080;c.height=1080;
    const ctx=c.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
    ctx.fillStyle='#102b52';ctx.fillRect(0,0,1080,1080);
    ctx.fillStyle='#eabb4d';ctx.fillRect(0,0,1080,18);
    ctx.strokeStyle='#416083';ctx.lineWidth=3;ctx.strokeRect(50,50,980,980);
    ctx.fillStyle='#eabb4d';ctx.font='bold 76px system-ui, sans-serif';ctx.fillText('MedPYQ',96,172);
    ctx.fillStyle='#dce9f9';ctx.font='36px system-ui, sans-serif';ctx.fillText(dayLabel(),96,246);
    ctx.fillStyle='#ffffff';ctx.font='bold 73px system-ui, sans-serif';ctx.fillText('Question of',96,400);ctx.fillText('the day',96,490);
    ctx.font='40px system-ui, sans-serif';ctx.fillText('Ready to test your recall?',96,600);
    ctx.fillStyle='#eabb4d';ctx.fillRect(96,685,888,92);
    ctx.fillStyle='#102b52';ctx.font='bold 39px system-ui, sans-serif';ctx.fillText('Try it at medpyq.com',126,746);
    ctx.fillStyle='#dce9f9';ctx.font='32px system-ui, sans-serif';ctx.fillText('NEET PG · INI-CET · FMGE · UPSC CMS',96,900);
    c.toBlob(blob=>{
      if(!blob){status(button,'Card could not be created.');return;}
      const a=document.createElement('a');const href=URL.createObjectURL(blob);
      a.href=href;a.download='MedPYQ-Daily-Quiz.png';a.click();setTimeout(()=>URL.revokeObjectURL(href),30000);
      event('download_promo_card',{content_type:'daily_quiz'});status(button,'Card saved');
    },'image/png');
  }catch{status(button,'Card unavailable on this device. Use Share daily quiz instead.');}
}
if(typeof document!=='undefined'){
  document.addEventListener('click',e=>{
    const share=e.target.closest?.('[data-growth-share="daily"]');if(share){void shareDaily(share);return;}
    const download=e.target.closest?.('[data-growth-download="daily"]');if(download){saveDaily(download);return;}
    if(e.target.closest?.('[data-growth-plans]'))event('view_plans',{placement:'home'});
    const practice=e.target.closest?.('[data-growth-practice]');if(practice){const params=practiceEvent(practice.dataset.growthPractice,practice.dataset.growthSubject);if(params)event('study_guide_practice',params);}
  });
}
