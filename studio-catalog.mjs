import {validExam} from './app-core.mjs';
export const validStudioId=id=>typeof id==='string'&&/^studio-(fmge|neet-pg|inicet|upsc-cms)-\d{4}-(annual|january|july|may|november)-(full-paper|part-[12]|paper-i{1,2}|shift-[12])$/.test(id);
export function studioEntries(raw,exam){
 return Object.entries(raw||{}).flatMap(([id,p])=>validStudioId(id)&&p?.id===id&&validExam(p.exam)&&p.exam===exam&&typeof p.title==='string'&&p.title.length<=120&&Number.isInteger(p.year)&&Number.isInteger(p.count)&&p.count>0&&p.count<=300&&Number.isInteger(p.time)&&p.time>0&&p.time<=600?[{id,file:id,title:p.title,year:String(p.year),count:p.count,time:p.time}]:[]).sort((a,b)=>b.year.localeCompare(a.year)||a.title.localeCompare(b.title));
}
export async function readStudioPaper(id,read){
 if(!validStudioId(id))throw Error('Unknown paper.');
 const p=await read('studio_papers/'+id),entry=studioEntries({[id]:p?.meta},p?.meta?.exam)[0];
 if(!entry||!Array.isArray(p.questions)||p.questions.length!==entry.count||new Set(p.questions.map(q=>q?.uid)).size!==entry.count||p.questions.some(q=>typeof q?.uid!=='string'||!Array.isArray(q.options)))throw Error('Paper unavailable.');
 return {meta:p.meta,questions:p.questions};
}
