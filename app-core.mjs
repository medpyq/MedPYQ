// Shared, deterministic test and dashboard helpers.
export const fmgeTestId = (session, part) => `fmge-${session}-part-${part}`;
export const storageKey = (uid, testId) => `medpyq_test_${uid}_${testId}`;
export const remainingSeconds = (deadline, now = Date.now()) => Math.max(0, Math.ceil((deadline - now) / 1000));
export const validExam = exam => ['neet-pg','inicet','fmge','upsc-cms'].includes(exam);
export function recordsForExam(history, tests, exam) {
    return Object.entries(history || {}).filter(([,r]) => r && typeof r === 'object')
        .map(([id,r]) => ({...r,id}))
        .filter(r => validExam(r.exam) ? r.exam === exam.toLowerCase() : tests.some(t => t.file === r.testFile && t.exam === exam))
        .sort((a,b) => (b.timestamp || 0) - (a.timestamp || 0));
}
export function sameQuestionOrder(ids, questions) {
    return Array.isArray(ids) && ids.length === questions.length && ids.every((id,i) => id === questions[i].uid);
}
export function restoreAnswers(answers, questions) {
    return Object.fromEntries(questions.map((q,i) => {
        const a = answers?.[i];
        const ans = typeof a?.ans === 'string' && /^[A-F]$/.test(a.ans) && a.ans.charCodeAt(0)-65 < q.options.length ? a.ans : null;
        return [i,{ans,status: ['ans','ans-review','review','unans','notvis'].includes(a?.status) ? a.status : 'notvis'}];
    }));
}
export function shuffle(items, random = Math.random) {
    for (let i=items.length-1;i>0;i--) { const j=Math.floor(random()*(i+1)); [items[i],items[j]]=[items[j],items[i]]; }
    return items;
}
export async function mapLimit(items, limit, fn) {
    const result = new Array(items.length); let next = 0;
    await Promise.all(Array.from({length:Math.min(limit,items.length)},async () => {
        while(next<items.length) { const i=next++; result[i]=await fn(items[i],i); }
    }));
    return result;
}
export function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
