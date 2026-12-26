// Keep native QBank records backwards compatible: ans is a letter only.
export function nativeProgress(record, key) {
 if (!record) return null;
 if (/^[A-F]$/.test(record.ans||'')) return {ans:record.ans,state:key ? (record.ans===key?'correct':'wrong') : (record.correct?'correct':'wrong')};
 return ['read','left','correct','wrong'].includes(record.state)?{state:record.state}:null;
}
export function nativeRecord(value,now=Date.now()) {
 if(!value)return null;
 if (/^[A-F]$/.test(value.ans||'')) return {ans:value.ans,correct:value.state==='correct',timestamp:now};
 if(!['read','left','correct','wrong'].includes(value.state))throw Error('Invalid study state');
 return {state:value.state,timestamp:now};
}
export function profSubject(subject,matchedKey='') {
 const key=subject==='ophthalmology'?'OPHTHAL':subject.toUpperCase();
 const variant=String(matchedKey).toUpperCase().match(/_(ED\d+)$/)?.[1];
 return variant?key+'_'+variant:key;
}
