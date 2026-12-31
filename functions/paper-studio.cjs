'use strict';
const {createHash}=require('node:crypto');
const {validateImage}=require('./answer-studio-assets.cjs');
const idPattern=/^studio-(fmge|neet-pg|inicet|upsc-cms)-(\d{4})-(annual|january|july|may|november)-(full-paper|part-[12]|paper-i{1,2}|shift-[12])$/;
const prefixes={fmge:'F','neet-pg':'N',inicet:'IN','upsc-cms':'CMS'};
const shaPattern=/^[a-f0-9]{40}$/;
const labels={fmge:'FMGE','neet-pg':'NEET PG',inicet:'INICET','upsc-cms':'UPSC CMS'};
const sessions={fmge:['january','july'],inicet:['may','november'],'neet-pg':['annual'],'upsc-cms':['annual']};
const parts={fmge:['part-1','part-2'],inicet:['full-paper'],'neet-pg':['full-paper','shift-1','shift-2'],'upsc-cms':['paper-i','paper-ii']};
const titleCase=s=>s[0].toUpperCase()+s.slice(1);
function stable(v){if(v===null||typeof v!=='object')return JSON.stringify(v);if(Array.isArray(v))return '['+v.map(stable).join(',')+']';return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';}
function samePaper(a,b){return !!a&&stable(a.meta)===stable(b.meta)&&stable(a.questions)===stable(b.questions);}
function validateMeta(m){
 const hit=idPattern.exec(m?.id||'');
 if(!hit||m.exam!==hit[1]||m.year!==Number(hit[2])||m.year<1990||m.year>2100||!Number.isInteger(m.count)||m.count<1||m.count>300||!Number.isInteger(m.time)||m.time<1||m.time>600||typeof m.title!=='string'||m.title.length>120||!m.title.trim()||typeof m.year_paper!=='string'||m.year_paper.length>80||m.legacy!==false)throw Error('Invalid new paper metadata.');
 const [,exam,year,session,part]=hit;
 if(!sessions[exam].includes(session)||!parts[exam].includes(part)||(exam==='fmge'&&m.count>150))throw Error('Invalid examination session or part.');
 const partName=part==='paper-i'?'Paper I':part==='paper-ii'?'Paper II':part==='full-paper'?'Full Paper':part.split('-').map(titleCase).join(' ');
 const title=labels[exam]+' '+(session==='annual'?'':titleCase(session)+' ')+year+(part==='full-paper'?'':' '+partName);
 const yearPaper=year+(session==='annual'?'':' '+titleCase(session))+(exam==='neet-pg'&&part!=='full-paper'?' '+partName:exam==='upsc-cms'?' '+partName:'');
 if(m.title!==title||m.year_paper!==yearPaper)throw Error('Paper metadata does not match selected session.');
 const historic=exam==='fmge'?(Number(year)>=2023&&Number(year)<=2025||year==='2026'&&session==='january'||year==='2022'&&session==='july'):exam==='inicet'?Number(year)>=2021&&Number(year)<=2025:exam==='upsc-cms'?Number(year)>=2023&&Number(year)<=2025:((Number(year)>=2018&&Number(year)<=2023||year==='2025')&&part==='full-paper'||year==='2024'&&part!=='full-paper');
 if(historic)throw Error('Use the existing historical paper workflow.');
 return {id:m.id,exam:m.exam,year:m.year,count:m.count,time:m.time,title,year_paper:yearPaper};
}
function selectPaper(meta,ids,bank){
 if(!Array.isArray(ids)||ids.length!==meta.count||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'||!new RegExp('^'+prefixes[meta.exam]+'[1-9]\\d*$').test(id)))throw Error('Invalid question order.');
 const byId=new Map(),wanted=new Set(ids);
 const subjects=['anatomy','physiology','biochemistry','pharmacology','microbiology','pathology','fmt','cfm','ent','ophthalmology','medicine','surgery','obg','paediatrics','orthopaedics','psychiatry','dermatology','anaesthesia','radiology'];
 for(const s of subjects)for(const q of Object.values(bank?.[s]||{})){
 if(!wanted.has(q?.q)||q.year_paper!==meta.year_paper||typeof q.stem!=='string'||!q.stem.trim()||!Array.isArray(q.options)||!q.options.length||!/^[A-F]$/.test(q.ans_key)||q.ans_key.charCodeAt(0)-65>=q.options.length)continue;
 const signature=JSON.stringify([q.stem,q.options,q.ans_key,q.img||'',q.explanation||'']);
 if(byId.has(q.q)&&byId.get(q.q).signature!==signature)throw Error('Inconsistent subject copies for '+q.q);
 if(!byId.has(q.q))byId.set(q.q,{signature,record:{...q,uid:q.legacy_qid||q.q,bankSubject:s}});
 }
 if(ids.some(id=>!byId.has(id)))throw Error('Import and validate all source questions first.');
 return ids.map(id=>byId.get(id).record);
}
async function uploadFigure({paperId,number,content,rights},token,fetcher=fetch){
 if(typeof paperId!=='string'||!idPattern.test(paperId)||!Number.isInteger(number)||number<1||number>300||rights!==true)throw Error('Invalid figure or missing redistribution confirmation.');
 validateImage(content);if(!token)throw Error('Asset uploader is not configured.');
 const bytes=Buffer.from(content,'base64'),digest=createHash('sha256').update(bytes).digest('hex');
 const gitSha=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 const path='papers/'+paperId+'/q-'+number+'-'+digest+'.webp';
 const root='https://api.github.com/repos/medpyq/assets',endpoint=root+'/contents/'+path;
 const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'};
 const call=(url,options={})=>fetcher(url,{headers,signal:AbortSignal.timeout(18000),...options});
 let check=await call(endpoint+'?ref=main'),commit;
 if(check.status===404){
 const put=await call(endpoint,{method:'PUT',body:JSON.stringify({message:'Add paper figure '+paperId,content,branch:'main'})});
 if(put.ok)commit=(await put.json()).commit?.sha;
 else if(![409,422].includes(put.status))throw Error('Image upload failed.');
 }
 if(!shaPattern.test(commit||'')){
 const ref=await call(root+'/git/ref/heads/main');if(!ref.ok)throw Error('Image revision unavailable.');
 commit=(await ref.json()).object?.sha;if(!shaPattern.test(commit||''))throw Error('Invalid image revision.');
 check=await call(endpoint+'?ref='+commit);if(!check.ok||(await check.json()).sha!==gitSha)throw Error('Image path conflict or incomplete upload. Retry.');
 }
 return {url:'https://cdn.jsdelivr.net/gh/medpyq/assets@'+commit+'/'+path};
}
async function scanPage({prompt,image,rights},key,fetcher=fetch){
 if(rights!==true||typeof prompt!=='string'||prompt.length>90000||typeof image!=='string'||image.length>5000000||!/^[A-Za-z0-9+/]+={0,2}$/.test(image))throw Error('Invalid source page or missing rights confirmation.');
 const b=Buffer.from(image,'base64');if(b.length<8||b.length>3700000||b[0]!==255||b[1]!==216||b[2]!==255)throw Error('Only JPEG page images are supported.');
 if(!key)throw Error('AI scanner is not configured.');
 const r=await fetcher('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',{method:'POST',headers:{'x-goog-api-key':key,'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:prompt},{inlineData:{mimeType:'image/jpeg',data:image}}]}],generationConfig:{responseMimeType:'application/json',maxOutputTokens:16384}}),signal:AbortSignal.timeout(90000)});
 if(!r.ok)throw Error('AI scan failed. Check API configuration or quota.');
 const data=await r.json(),candidate=data.candidates?.[0];
 if(candidate?.finishReason!=='STOP')throw Error('Incomplete AI response. Scan a smaller page or use Copy Prompt.');
 let parsed;try{parsed=JSON.parse(candidate.content.parts.filter(p=>!p.thought).map(p=>p.text||'').join(''));}catch{throw Error('AI response is not valid JSON.');}
 if(!Array.isArray(parsed?.questions)||parsed.questions.length>300)throw Error('Invalid AI question response.');
 return parsed;
}
module.exports={validateMeta,selectPaper,uploadFigure,scanPage,samePaper};
