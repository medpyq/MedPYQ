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
