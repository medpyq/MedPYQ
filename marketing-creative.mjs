// One deterministic, answer-free layout for the admin preview and social renderer.
export const WIDTH=1080, HEIGHT=1920;
const C={bg:'#0b1d36',card:'#102b52',gold:'#efc15b',white:'#f8fafc',muted:'#b9cbe0',border:'#31537a',option:'#193c62',ink:'#102b52'};
export const cleanText=value=>String(value??'').normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028\u2029\u202a-\u202e\u2060\u2066-\u2069\ufeff\ufffc\ufffd]/gu,' ').replace(/\s+/gu,' ').trim();
const units=c=>/[ilI1.,:;'!|]/.test(c)?.34:/[MW@%&]/.test(c)?.99:/[A-Z0-9]/.test(c)?.75:c===' '?.35:/[a-z]/.test(c)?.60:.85;
const width=(s,size)=>Array.from(s).reduce((n,c)=>n+units(c),0)*size*1.10;
export function wrapLines(raw,maxWidth,size){
 const s=cleanText(raw);if(!s)return [];
 const lines=[];let line='';
 for(const word of s.split(' ')){
  const parts=[];let part='';
  for(const c of Array.from(word)){if(part&&width(part+c,size)>maxWidth){parts.push(part);part=c;}else part+=c;}
  if(part)parts.push(part);
  for(const chunk of parts){const candidate=line?line+' '+chunk:chunk;if(line&&width(candidate,size)>maxWidth){lines.push(line);line=chunk;}else line=candidate;}
 }
 if(line)lines.push(line);return lines;
}
const box=(x,y,w,h,color)=>({kind:'box',x,y,w,h,color});
const line=(text,x,y,size,color=C.white,bold=false)=>({kind:'text',text:cleanText(text),x,y,size,color,bold});
export function creativeLayout({title,stem,options,subject,date}){
 if(!Array.isArray(options)||options.length!==4||!title||!stem||!date)throw Error('A complete approved four-option question is required');
 const items=[box(0,0,WIDTH,HEIGHT,C.bg),box(70,185,865,1455,C.card),box(70,185,865,8,C.gold),
   line('MedPYQ',105,224,64,C.gold,true),line('PYQ CHALLENGE',108,308,28,C.white,true),
   box(106,355,795,2,C.border)];
 const titles=wrapLines(title,790,34);if(titles.length>2)throw Error('Exam attribution too long');
 titles.forEach((t,i)=>items.push(line(t,107,383+i*42,34,C.gold,true)));
 const subjectText=cleanText(subject);let subjectSize=25;while(width(subjectText.toUpperCase(),subjectSize)>790&&subjectSize>18)subjectSize--;
 const sy=383+titles.length*42+10;
 items.push(line(subjectText.toUpperCase(),108,sy,subjectSize,C.muted,true));
 const start=sy+60,end=1388;let chosen;
 for(let size=43;size>=32;size--){
  const os=Math.max(29,size-5),sh=Math.ceil(size*1.30),oh=Math.ceil(os*1.28),ss=wrapLines(stem,785,size),opts=options.map(o=>wrapLines(o,690,os));
  if(!ss.length||opts.some(x=>!x.length))throw Error('Empty approved question or option');
  const heights=opts.map(ls=>Math.max(89,ls.length*oh+34));
  const total=ss.length*sh+29+heights.reduce((a,b)=>a+b,0)+3*12;
  if(start+total<=end){chosen={size,os,sh,oh,ss,opts,heights,total};break;}
 }
 if(!chosen)throw Error('Question cannot fit safely in the creative.');
 const {size,os,sh,oh,ss,opts,heights,total}=chosen;
 ss.forEach((s,i)=>items.push(line(s,108,start+i*sh,size,C.white,true)));
 let y=start+ss.length*sh+29;
 // Use available vertical space for the choices, not an empty lower half.
 const bonus=Math.min(24,Math.floor((end-start-total)/4));
 opts.forEach((ls,i)=>{
  const h=heights[i]+bonus;items.push(box(104,y,797,h,C.option),box(104,y,4,h,C.border));
  items.push(box(121,y+Math.round((h-57)/2),57,57,C.gold));
  items.push(line(String.fromCharCode(65+i),139,y+Math.round((h-37)/2),30,C.ink,true));
  const ty=y+Math.round((h-ls.length*oh)/2);
  ls.forEach((t,j)=>items.push(line(t,196,ty+j*oh,os,C.white)));
  y+=h+12;
 });
 items.push(box(104,1420,797,130,C.gold),line('SUBMIT YOUR ANSWER',126,1440,28,C.ink,true),
   line('medpyq.com/quiz',126,1481,39,C.ink,true),line('Challenge date: '+cleanText(date),108,1572,25,C.muted));
 return {width:WIDTH,height:HEIGHT,items};
}
export function drawCreative(canvas,layout){
 canvas.width=layout.width;canvas.height=layout.height;
 const ctx=canvas.getContext('2d');ctx.textAlign='left';ctx.textBaseline='top';
 for(const item of layout.items){
  ctx.fillStyle=item.color;
  if(item.kind==='box')ctx.fillRect(item.x,item.y,item.w,item.h);
  else{ctx.font=(item.bold?'bold ':'')+item.size+'px "DejaVu Sans", Arial, sans-serif';ctx.fillText(item.text,item.x,item.y);}
 }
 return canvas;
}
export function captionFor(question,channel='instagram'){
 const url=new URL('https://www.medpyq.com/quiz.html');
 url.search=new URLSearchParams({d:question.date,utm_source:channel,utm_medium:'organic_social',utm_campaign:'pyq_challenge'});
 const tip=cleanText(question.stem)+'\n'+question.options.map((o,i)=>String.fromCharCode(65+i)+'. '+cleanText(o)).join('\n');
 const cta=channel==='instagram'||channel==='youtube'?'Open medpyq.com/quiz and choose '+question.date+' to submit your answer.':'Submit your answer: '+url;
 return [cleanText(question.source||question.title),tip,cta,'Practise previous-year questions with MedPYQ Pro.','#MedPYQ #PYQ #MedicalStudents'].join('\n\n');
}
