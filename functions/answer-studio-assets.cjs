'use strict';
const {createHash,randomUUID}=require('node:crypto');
const REPOS=Object.freeze({med:{repo:'medpyq/assets',prefix:''},prof:{repo:'mbbsprofsprep/MBBS-PROFS-PREP',prefix:'assets/'}});
const EXAMS=new Set(['neet-pg','inicet','fmge','upsc-cms']);
const safe=(v)=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(v)&&!['__proto__','constructor','prototype'].includes(v.toLowerCase());
const slug=(v,fallback='general')=>String(Array.isArray(v)?v[0]||'':v||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80).replace(/-+$/,'')||fallback;
function identity(d){
 if(!d||!['med','prof'].includes(d.platform)||!safe(d.subject)||!safe(d.id))throw Error('Invalid source question.');
 const origin=d.platform==='med'?d.exam:d.college;
 if(!safe(origin)||(d.platform==='med'&&!EXAMS.has(origin)))throw Error('Invalid question origin.');
 return {platform:d.platform,origin,subject:d.subject,id:d.id};
}
const ownerHash=q=>createHash('sha256').update([q.platform,q.origin,q.platform==='prof'?q.subject.toLowerCase():'',q.id.toUpperCase()].join('|')).digest('hex').slice(0,16);
const base=q=>'https://cdn.jsdelivr.net/gh/'+REPOS[q.platform].repo+'@main/';
function planAsset(q,chapter,topic,replaceUrl,nonce=randomUUID()){
 const {repo,prefix}=REPOS[q.platform],suffix=ownerHash(q),root=base(q);
 let path;
 if(replaceUrl){
  if(typeof replaceUrl!=='string'||!replaceUrl.startsWith(root))throw Error('Only an image uploaded for this question can be replaced.');
  path=replaceUrl.slice(root.length);
  const rel=path.slice(prefix.length);
  if(!path.startsWith(prefix)||!/^[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+\.webp$/.test(rel)||!new RegExp('-'+suffix+'-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\\.webp$').test(rel))throw Error('Image does not belong to this question.');
 }else path=prefix+[slug(q.subject),slug(chapter),slug(topic,'explanations'),slug(q.id)+'-'+suffix+'-'+nonce+'.webp'].join('/');
 return {repo,path,url:root+path,replace:Boolean(replaceUrl)};
}
function validateImage(content){
 if(typeof content!=='string'||content.length>2800000||!/^[A-Za-z0-9+/]+={0,2}$/.test(content))throw Error('Invalid or oversized image.');
 const b=Buffer.from(content,'base64');
 if(b.length<20||b.length>2000000||b.toString('base64')!==content||b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,12)!=='WEBP'||b.readUInt32LE(4)!==b.length-8||!['VP8 ','VP8L','VP8X'].includes(b.toString('ascii',12,16)))throw Error('Only valid WebP images up to 2 MB are accepted.');
 return content;
}
function findMedQuestion(bank,id){
 const matches=Object.values(bank||{}).filter(q=>q&&typeof q.stem==='string'&&[q.q,q.legacy_qid].some(k=>k===id));
 return matches.length===1?matches[0]:null;
}
async function uploadAsset(plan,content,token,fetcher=fetch){
 if(!token)throw Error('Image upload is not configured.');
 const endpoint='https://api.github.com/repos/'+plan.repo+'/contents/'+plan.path;
 const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'};
 const old=await fetcher(endpoint+'?ref=main',{headers,signal:AbortSignal.timeout(12000)});
 let sha;
 if(plan.replace){if(!old.ok)throw Error('Existing image not found or inaccessible.');sha=(await old.json()).sha;if(!/^[a-f0-9]{40}$/.test(sha||''))throw Error('Invalid existing image.');}
 else if(old.status!==404)throw Error('New image path is not available.');
 const result=await fetcher(endpoint,{method:'PUT',headers,body:JSON.stringify({message:plan.replace?'Replace answer illustration':'Add answer illustration',content,branch:'main',...(sha?{sha}:{})}),signal:AbortSignal.timeout(18000)});
 if(!result.ok)throw Error('GitHub image write failed ('+result.status+').');
 const commit=(await result.json()).commit?.sha;
 if(!/^[a-f0-9]{40}$/.test(commit||''))throw Error('GitHub did not confirm the image commit.');
 let purgeRequested=false;
 try{purgeRequested=(await fetcher(plan.url.replace('cdn.jsdelivr.net','purge.jsdelivr.net'),{signal:AbortSignal.timeout(5000)})).ok;}catch{}
 return {url:plan.url, previewUrl:plan.url.replace('@main/','@'+commit+'/'),purgeRequested};
}
module.exports={identity,slug,planAsset,validateImage,findMedQuestion,uploadAsset};
