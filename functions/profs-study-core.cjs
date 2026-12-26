'use strict';
const SAFE=/^[A-Za-z0-9_-]+$/;
const safe=(s,max=120)=>typeof s==='string'&&s.length>0&&s.length<=max&&SAFE.test(s)&&!['__proto__','constructor','prototype'].includes(s.toLowerCase());
const aliases={ANATOMY:['ANAT'],PHYSIOLOGY:['PHYSIO'],BIOCHEMISTRY:['BIOCHEM'],PATHOLOGY:['PATHO'],PHARMACOLOGY:['PHARMA'],MICROBIOLOGY:['MICRO'],FMT:['FORENSIC'],OPHTHAL:['OPHTHALMOLOGY'],CFM:['PSM'],PSYCHIATRY:['PSYCH'],ORTHOPAEDICS:['ORTHO','ORTHOPEDICS'],MEDICINE:['MED'],SURGERY:['SURG'],PAEDIATRICS:['PEDIATRICS','PEDS'],DERMATOLOGY:['DERMA'],ANAESTHESIA:['ANESTHESIA'],RADIOLOGY:['RADIO']};
function validBank(b){
 if(!b||!safe(b.college,40)||!safe(b.subject,40)||!/^[a-z0-9_-]+$/.test(b.college)||!/^[A-Z0-9_]+$/.test(b.subject)||!safe(b.matchedKey,40))return false;
 const [base,edition]=b.subject.split(/_(?=ED\d+$)/),suffix=edition?'_'+edition:'';
 const candidate=b.matchedKey.toUpperCase();
 if(!Object.hasOwn(aliases,base)&&!['ENT','OBG'].includes(base))return false;
 return [base,...(aliases[base]||[])].some(x=>candidate===x+suffix);
}
function bookmarkKey(bank,b,id){
 if(!validBank(b)||!safe(id))throw Error('Invalid question key');
 const name=typeof bank?.collegeName==='string'&&bank.collegeName.trim()?bank.collegeName.trim():'AIIMS '+b.college.toUpperCase();
 // This is the native Profs getUniqueQuestionId format.
 return (name+'_'+b.subject+'_'+id).replace(/[.#$\[\]/]/g,'').replace(/\s+/g,'_');
}
function questionFromBank(bank,id){return Object.values(bank?.qnaData||bank||{}).find(q=>q&&q.q===id);}
function bookmarkPayload(bank,b,q,now=Date.now()){
 const edition=b.subject.match(/_(ED\d+)$/)?.[1]||'',subject=b.subject.replace(/_ED\d+$/,'');
 return {q:q.q,stem:String(q.stem||''),type:q.type||'MCQ',options:Array.isArray(q.options)?q.options:[],ans_key:q.ans_key||'',image:q.image||q.img||'',ans_image:q.ans_image||'',chapter:Array.isArray(q.chapter)?q.chapter.join(', '):String(q.chapter||'General'),subject,mode:'review',answer:q.answer||q.explanation||'',collegeCode:b.college,subjectCode:subject,versionCode:edition.toLowerCase(),current_step:1,next_review_date:now,timestamp:new Date(now).toISOString()};
}
function nativeCollections(bank,b,bookmarks,notes){
 const outB={},outN={};
 for(const q of Object.values(bank?.qnaData||bank||{})){
  if(!safe(q?.q))continue;
  const key=bookmarkKey(bank,b,q.q),id=b.college+'/'+b.subject+'/'+q.q;
  if(bookmarks?.[key])outB[id]=bookmarks[key];if(notes?.[key])outN[id]=notes[key];
 }
 return {bookmarks:outB,notes:outN};
}
module.exports={safe,validBank,bookmarkKey,questionFromBank,bookmarkPayload,nativeCollections};
