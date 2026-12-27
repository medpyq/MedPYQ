import {AVAILABLE_TESTS} from './test-catalog.mjs';

// Keep filename IDs stable for history, resume and existing deep links.
const legacyMock={id:'neet-pg',file:'neet-pg-mock-1.json',qs:200};
export const PROTECTED_PAPERS=Object.freeze([...AVAILABLE_TESTS,legacyMock].map(p=>Object.freeze({exam:p.id,file:p.file,count:p.qs,key:p.file.slice(0,-5)})));
export function paperDescriptor(file){
 return PROTECTED_PAPERS.find(p=>p.file===file)||null;
}
export function paperPath(file){
 const p=paperDescriptor(file);
 if(!p)throw Error('Unknown exam paper');
 return 'protected_test_papers/'+p.exam+'/'+p.key;
}
export function validatePaperQuestions(questions,count){
 if(!Array.isArray(questions)||questions.length!==count||questions.some(q=>!q||q.q==null||!Array.isArray(q.options)))throw Error('Invalid exam paper content');
 return questions;
}
export async function loadProtectedPaper(file,read){
 const p=paperDescriptor(file),path=paperPath(file);
 const data=await read(path);
 if(!data||data.file!==file||data.count!==p.count||typeof data.payload!=='string')throw Error('Exam paper unavailable');
 let questions;try{questions=JSON.parse(data.payload);}catch{throw Error('Invalid exam paper content');}
 return validatePaperQuestions(questions,p.count);
}
