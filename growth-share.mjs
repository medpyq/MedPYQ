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
// Personal revision export: only snapshot the question already rendered on the current screen.
// Public Share remains link-only; never include user identity, private IDs, scores or progress.
const CARD_WIDTH=1080, CARD_MARGIN=64, CARD_MAX_HEIGHT=14500;
const FONT='system-ui, -apple-system, sans-serif';
function readBlock(el,extra=[]){
  const text=String(el?.innerText||el?.textContent||'').replace(/\r/g,'').replace(/\n{3,}/g,'\n\n').trim();
  const images=[...Array.from(el?.querySelectorAll('img')||[]),...extra].map(img=>img.currentSrc||img.getAttribute('src')).filter(Boolean);
  return {text,images:[...new Set(images)]};
}
export function readDailyCard(root,explanation,now=new Date()){
  if(!root||root.style.display==='none')return null;
  const stemEl=root.querySelector('#qotd-stem'),primary=root.querySelector('#qotd-img');
  const question=readBlock(stemEl,primary?.getAttribute('src')?[primary]:[]);
  const options=Array.from(root.querySelectorAll('#qotd-options > [id^="qotd-opt-"]')).map(el=>({
    letter:el.id.slice(-1),...readBlock(el.querySelector('div'))
  }));
  if((!question.text&&!question.images.length)||options.length<2||options.some(x=>!x.text&&!x.images.length))return null;
  const answer=options.some(x=>x.letter===root.dataset.cardAnswer)?root.dataset.cardAnswer:'';
  const date=root.dataset.cardDate;
  const day=/^\d{4}-\d{2}-\d{2}$/.test(date||'')?new Date(date+'T12:00:00+05:30'):now;
  const exam=String(root.dataset.cardExam||'').toUpperCase();
  return {date:dayLabel(Number.isNaN(day.getTime())?now:day),exam:({'NEET-PG':'NEET PG','INICET':'INI-CET','UPSC-CMS':'UPSC CMS','FMGE':'FMGE'})[exam]||'',question,options,answer,explanation:answer?readBlock(explanation):null};
}
export function wrapCardText(ctx,text,width,font){
  ctx.font=font;const lines=[];
  for(const para of String(text||'').split('\n')){
    if(!para.trim()){lines.push('');continue;}
    let line='';
    for(const word of para.trim().split(/\s+/)){
      if(ctx.measureText(word).width>width){
        if(line){lines.push(line);line='';}
        for(const ch of word){
          if(line&&ctx.measureText(line+ch).width>width){lines.push(line);line='';}
          line+=ch;
        }
      }else{
        const next=line?line+' '+word:word;
        if(line&&ctx.measureText(next).width>width){lines.push(line);line=word;}else line=next;
      }
    }
    if(line)lines.push(line);
  }
  return lines;
}
function loadCardImage(src){
  return new Promise(resolve=>{
    const img=new Image();let done=false;let timer;
    const finish=value=>{if(done)return;done=true;clearTimeout(timer);img.onload=img.onerror=null;resolve(value);};
    try{
      const url=new URL(src,location.href);
      if(!['https:','http:','data:','blob:'].includes(url.protocol)){finish(null);return;}
      if(url.protocol==='http:'||url.protocol==='https:')img.crossOrigin='anonymous';
      img.onload=()=>finish(img.naturalWidth&&img.naturalHeight?img:null);
      img.onerror=()=>finish(null);
      timer=setTimeout(()=>finish(null),7000);img.src=url.href;
    }catch{finish(null);}
  });
}
function rounded(ctx,x,y,w,h,r,fill,stroke){
  ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
  ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke();}
}
// Two-pass layout: measure first, then paint an exact-height PNG so long questions never clip.
export function drawDailyCard(canvas,card,images=new Map()){
  canvas.width=CARD_WIDTH;canvas.height=1080;
  let ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
  const w=CARD_WIDTH-2*CARD_MARGIN,ops=[];let y=0,missing=0;
  const rect=(x,top,width,height,color)=>ops.push(c=>{c.fillStyle=color;c.fillRect(x,top,width,height);});
  const round=(x,top,width,height,r,color,border)=>ops.push(c=>rounded(c,x,top,width,height,r,color,border));
  const label=(text,x,top,font,color)=>ops.push(c=>{c.font=font;c.fillStyle=color;c.textBaseline='top';c.fillText(text,x,top);});
  const write=(text,x,top,width,size,lineHeight,color,bold=false)=>{
    const font=(bold?'700 ':'400 ')+size+'px '+FONT;
    const lines=wrapCardText(ctx,text,width,font);
    for(let i=0;i<lines.length;i++)label(lines[i],x,top+i*lineHeight,font,color);
    return top+lines.length*lineHeight;
  };
  const drawImages=(block,x,top,width)=>{
    for(const src of block.images){
      const img=images.get(src);
      if(!img){missing++;top=write('Image not available in export. View the original question at medpyq.com.',x,top,width,24,34,'#64748b')+12;continue;}
      const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;
      const scale=Math.min(width/iw,580/ih),dw=Math.round(iw*scale),dh=Math.round(ih*scale);
      if(dw<1||dh<1){missing++;continue;}
      const dx=x+Math.round((width-dw)/2),dy=top;
      ops.push(c=>c.drawImage(img,dx,dy,dw,dh));top+=dh+20;
    }
    return top;
  };
  rect(0,0,CARD_WIDTH,174,'#0f2b52');rect(0,0,CARD_WIDTH,12,'#eebb4d');
  label('MedPYQ',CARD_MARGIN,35,'800 52px '+FONT,'#eebb4d');
  label('QUESTION OF THE DAY',CARD_MARGIN,105,'700 26px '+FONT,'#e1eaf7');
  const dateText=[card.exam,card.date].filter(Boolean).join('  ·  ');
  const dateFont='500 26px '+FONT;ctx.font=dateFont;
  label(dateText,CARD_WIDTH-CARD_MARGIN-ctx.measureText(dateText).width,55,dateFont,'#fff');
  y=212;
  y=write(card.question.text,CARD_MARGIN,y,w,37,49,'#102b52',true);y+=16;
  y=drawImages(card.question,CARD_MARGIN,y,w);y+=12;
  for(const opt of card.options){
    const top=y,pad=20,bodyX=CARD_MARGIN+82,bodyW=w-106,bodyTop=top+pad;
    const at=ops.length;
    let bottom=write(opt.text,bodyX,bodyTop,bodyW,33,44,'#334155');
    if(opt.images.length)bottom=drawImages(opt,bodyX,bottom+12,bodyW);
    const height=Math.max(82,bottom-top+pad),correct=card.answer===opt.letter;
    ops.splice(at,0,c=>rounded(c,CARD_MARGIN,top,w,height,17,correct?'#e7f5ec':'#f7f9fc',correct?'#7ab995':'#dce5ef'));
    round(CARD_MARGIN+17,top+18,47,47,23,correct?'#c8ebd4':'#e8edf4');
    const letterFont='700 28px '+FONT;ctx.font=letterFont;label(opt.letter,CARD_MARGIN+40.5-ctx.measureText(opt.letter).width/2,top+25,letterFont,correct?'#17643d':'#526681');
    y=top+height+14;
  }
  if(card.answer){
    const top=y+16,at=ops.length;
    const correct=card.options.find(x=>x.letter===card.answer);
    label('CORRECT ANSWER',CARD_MARGIN+25,top+20,'700 25px '+FONT,'#17643d');
    let bottom=write(card.answer+'. '+(correct?.text||'See the option above'),CARD_MARGIN+25,top+58,w-50,34,44,'#135c36',true);
    if(card.explanation?.text){bottom+=20;label('Explanation',CARD_MARGIN+25,bottom,'700 29px '+FONT,'#0f2b52');bottom+=41;bottom=write(card.explanation.text,CARD_MARGIN+25,bottom,w-50,29,39,'#334155');}
    if(card.explanation?.images.length)bottom=drawImages(card.explanation,CARD_MARGIN+25,bottom+14,w-50);
    const height=bottom-top+25;ops.splice(at,0,c=>rounded(c,CARD_MARGIN,top,w,height,18,'#f0faf4','#c7e6d2'));y=top+height+24;
  }
  const footerTop=y+16,height=Math.max(footerTop+112,1080);
  if(height>CARD_MAX_HEIGHT)throw Error('Card too long');
  canvas.height=height;ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,CARD_WIDTH,height);
  for(const op of ops)op(ctx);
  ctx.fillStyle='#0f2b52';ctx.fillRect(0,height-96,CARD_WIDTH,96);ctx.fillStyle='#eebb4d';ctx.font='700 29px '+FONT;ctx.textBaseline='middle';ctx.fillText('medpyq.com',CARD_MARGIN,height-48);
  ctx.font='500 25px '+FONT;ctx.fillStyle='#fff';const footer=card.answer?'Save • Revise • Recall':'Answer on MedPYQ';ctx.fillText(footer,CARD_WIDTH-CARD_MARGIN-ctx.measureText(footer).width,height-48);
  return {height,missing};
}
async function saveDaily(button){
  if(button.disabled)return;
  const root=button.closest('#qotd-content')||document.querySelector('#qotd-content');
  const data=readDailyCard(root,document.getElementById('qotd-expl-text'));
  if(!data){status(button,'Wait for today’s question to load, then try again.');return;}
  button.disabled=true;status(button,'Creating your revision card…');
  try{
    const urls=[...new Set([data.question,...data.options,...(data.explanation?[data.explanation]:[])].flatMap(x=>x.images))];
    const images=new Map(await Promise.all(urls.map(async url=>[url,await loadCardImage(url)])));
    const c=document.createElement('canvas');const result=drawDailyCard(c,data,images);
    const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
    if(!blob)throw Error('Could not create PNG');
    const a=document.createElement('a'),href=URL.createObjectURL(blob);
    a.href=href;a.download='MedPYQ-'+(data.answer?'Revision':'Daily-Question')+'-'+data.date.replace(/\s+/g,'-')+'.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),30000);
    event('download_promo_card',{content_type:'daily_quiz'});status(button,result.missing?'Card saved; an image could not be included.':'Revision card saved');
  }catch(err){status(button,err?.message==='Card too long'?'This question is too long for a single image. View it on MedPYQ.':'Could not create the card. Please try again.');}
  finally{button.disabled=false;}
}
if(typeof document!=='undefined'){
  document.addEventListener('click',e=>{
    const share=e.target.closest?.('[data-growth-share="daily"]');if(share){void shareDaily(share);return;}
    const download=e.target.closest?.('[data-growth-download="daily"]');if(download){saveDaily(download);return;}
    if(e.target.closest?.('[data-growth-plans]'))event('view_plans',{placement:'home'});
    const practice=e.target.closest?.('[data-growth-practice]');if(practice){const params=practiceEvent(practice.dataset.growthPractice,practice.dataset.growthSubject);if(params)event('study_guide_practice',params);}
  });
}
