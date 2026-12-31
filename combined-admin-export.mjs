import {isAdminUser} from './roles.mjs';

// Export commands are shortcuts, never credentials.
export const canExportCombined=({user,admin,combined,owner,ready})=>
 combined===true&&admin===true&&ready===true&&!!owner&&user?.uid===owner&&isAdminUser(user);
export const normalizeExportCommand=value=>{
 const code=String(value||'').toLowerCase().replace(/\s+/g,'');
 return code==='777pankaj'?'copy':code==='777calm'||code==='777call'?'json':null;
};
const array=value=>Array.isArray(value)?value:[];
const idOf=q=>String(q.uid||q.id||q.q||'');
const unique=list=>[...new Map(list.filter(q=>q&&idOf(q)).map(q=>[idOf(q).toUpperCase(),q])).values()];
export function linkedExportGroups(text,resolve){
 const groups=[],missing=new Set();
 for(const line of String(text||'').split('\n').map(v=>v.trim()).filter(Boolean)){
  const colon=line.indexOf(':');
  const title=colon<0?'Linked Concept':line.slice(0,colon).trim()||'Linked Concept';
  const ids=(colon<0?line:line.slice(colon+1)).split(',').map(v=>v.trim()).filter(Boolean);
  const questions=[];
  for(const id of ids){const q=resolve(id);if(q)questions.push(q);else missing.add(id);}
  if(questions.length)groups.push({title,questions:unique(questions)});
 }
 if(missing.size)throw Error('Unresolved or ambiguous QIDs: '+[...missing].join(', ')+'. Load the relevant banks or use their exact reference IDs.');
 return groups;
}
export function recordForExport(q,{linked=false}={}){
 const type=q.kind==='Theory'||q.type==='Theory'?'Theory':q.kind==='MCQ'||q.type==='MCQ'||array(q.options).length>=2?'MCQ':'Theory';
 const record={q:String(q.q||q.id||q.uid),uid:idOf(q),type,stem:String(q.stem||''),source:String(q.source||q.examKey||''),subject:String(q.subject||''),chapter:q.chapter||array(q.chapters).join(' / ')||'General',examBatch:String(q.year||q.examBatch||q.batch||''),ans_key:String(q.ans_key||'')};
 if(q.matchedKey)record.bank=String(q.matchedKey);
 if(type==='MCQ')record.options=array(q.options).map(String);
 if(q.img)record.img=Array.isArray(q.img)?q.img.map(String):String(q.img);
 if(!linked){record.explanation=String(q.explanation||q.answer||'');}
 return record;
}
export function buildExport(groups,{subject,linked=false,stripHtml}){
 const questions=unique(groups.flatMap(g=>g.questions)),qnaData=questions.map(q=>recordForExport(q,{linked}));
 if(!qnaData.length)throw Error('No questions match this export.');
 const byId=new Map(qnaData.map(q=>[q.uid.toUpperCase(),q]));
 const prompt='Analyze these previous-year questions and generate a concise exam-oriented study checklist. Use color-coded numbered headings (🔴🟠🟡🟢) in the format “🔴 1. Topic Name (xN)”, where xN counts DISTINCT THEORY questions only. Under each heading include exactly one checkbox line (☐) of compressed keywords (no explanations), followed by one bracketed code line [theory QIDs | MCQ QIDs]. Order topics by theory count only; place MCQ-only topics last. Assign each supplied reference ID exactly once to its dominant topic. Preserve reference IDs exactly and avoid redundancy.';
 const lines=linked?[]:[prompt,''];
 for(const group of groups){
  if(linked&&group.title!=='Linked Concept')lines.push('=== '+group.title.toUpperCase()+' ===');
  for(const [i,q] of unique(group.questions).entries()){
   const r=byId.get(idOf(q).toUpperCase());if(!r)continue;
   // Use collision-safe viewer references; retain the familiar native QID and exam label.
   const label=r.q===r.uid?r.uid:r.uid+' ('+r.q+')';
   lines.push((linked?(i+1)+'. ['+label+']':'Q '+label+' ['+r.type+']')+' ['+r.examBatch+']: '+stripHtml(r.stem));
   for(const [j,opt] of array(r.options).entries())lines.push('   '+String.fromCharCode(65+j)+') '+stripHtml(opt));
   lines.push('');
  }
 }
 const payload={subject,source:'Combined Study (loaded banks)',totalQuestions:qnaData.length,qnaData};
 if(linked)payload.topicGroups=groups.map(g=>({topicTitle:g.title,qids:unique(g.questions).map(idOf)}));
 return {text:lines.join('\n').trim(),payload};
}
export function htmlToExportText(value){
 const doc=new DOMParser().parseFromString(String(value||''),'text/html');
 doc.querySelectorAll('script,style,iframe,object').forEach(n=>n.remove());
 doc.querySelectorAll('br,hr').forEach(n=>n.replaceWith(doc.createTextNode('\n')));
 doc.querySelectorAll('p,div,li,tr,h1,h2,h3,h4,h5,h6').forEach(n=>n.append(doc.createTextNode('\n')));
 doc.querySelectorAll('td,th').forEach(n=>n.append(doc.createTextNode(' ')));
 return doc.body.textContent.replace(/[^\S\n]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim();
}
