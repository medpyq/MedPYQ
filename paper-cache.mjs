import {FMGE_SESSIONS,fmgePaperQuestions} from './fmge-live-test.mjs';
import {fmgeTestId} from './app-core.mjs';
import {canonicalSubject} from './question-sync.mjs';
export function buildFmgePaperCache(bank) {
    return FMGE_SESSIONS.flatMap(session=>[1,2].map(part=>{
        const questions=fmgePaperQuestions(bank,session.key,part);
        return {id:fmgeTestId(session.key,part),session:session.key,part,title:session.title+' Part '+part,count:questions.length,questions};
    }));
}
export function validateFmgeCache(data,session,part) {
    const config=FMGE_SESSIONS.find(p=>p.key===session);
    if(!config || ![1,2].includes(part) || !data || data.session!==session || data.part!==part || data.count!==150 || !Array.isArray(data.questions)||data.questions.length!==150) return null;
    // Reuse canonical range, validation and deduplication logic.
    const bank={};
    for(const q of data.questions) {
        if(!q || !canonicalSubject(q.bankSubject)) return null;
        (bank[canonicalSubject(q.bankSubject)] ||= []).push(q);
    }
    const validated=fmgePaperQuestions(bank,session,part);
    return validated.length===150?validated:null;
}

 // Public catalog contains counts only, never question text or answer keys.
export function buildFmgeCatalog(records,now=Date.now()){
    return {updatedAt:now,papers:Object.fromEntries(records.map(p=>[p.id,p.count]))};
}
export function validFmgeCatalog(value,now=Date.now()){
    if(!value||!Number.isFinite(value.updatedAt)||value.updatedAt>now+300000||now-value.updatedAt>7*86400000||!value.papers)return null;
    const expected=FMGE_SESSIONS.flatMap(s=>[1,2].map(p=>fmgeTestId(s.key,p)));
    if(Object.keys(value.papers).length!==expected.length||!expected.every(id=>Number.isInteger(value.papers[id])&&value.papers[id]>=0&&value.papers[id]<=150))return null;
    return {updatedAt:value.updatedAt,papers:Object.fromEntries(expected.map(id=>[id,value.papers[id]]))};
}
