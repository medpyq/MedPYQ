const test=require('node:test'),assert=require('node:assert/strict');
const {EXAMS,inputSignature,shouldRebuild,MAX_RECONCILIATION}=require('./teen-patti-refresh-policy.cjs');
const {nativeCollectionsForIds,readNativeQuestion,validStudyIds}=require('./profs-study-core.cjs');
test('unchanged sources skip full download, edits and weekly reconciliation rebuild',()=>{
 const revisions=Object.fromEntries(EXAMS.map(e=>[e,100]));
 const meta={deoghar:{SURGERY:{version:1}}};
 const signature=inputSignature(revisions,meta,{},{},{});
 const previous={schema:1,signature,lastFullAt:1000};
 const common={revisions,meta,signature,previous,now:2000};
 assert.equal(shouldRebuild(common),false);
 assert.equal(shouldRebuild({...common,signature:inputSignature(revisions,meta,{N1:'changed'},{},{})}),true);
 assert.equal(shouldRebuild({...common,now:1000+MAX_RECONCILIATION}),true);
 assert.equal(shouldRebuild({...common,revisions:{}}),true);
 assert.equal(shouldRebuild({...common,meta:null}),true);
 assert.equal(inputSignature({b:2,a:1},meta,{},{},{}),inputSignature({a:1,b:2},meta,{},{},{}));
});
test('native sync keys and direct question fetch use small records, fallback for old clients',async()=>{
 const b={college:'deoghar',subject:'SURGERY',matchedKey:'SURGERY'},bank={collegeName:'AIIMS Deoghar',qnaData:{abc:{q:'Q1',stem:'A'}}};
 const prefix='question_banks/deoghar/SURGERY',calls=[];
 const read=async path=>{calls.push(path);return path===prefix?bank:path===prefix+'/qnaData/abc'?bank.qnaData.abc:path===prefix+'/collegeName'?bank.collegeName:null;};
 assert.deepEqual(await readNativeQuestion(read,b,'Q1','abc'),{q:bank.qnaData.abc,bank:{collegeName:bank.collegeName}});
 assert.deepEqual(calls,[prefix+'/qnaData/abc',prefix+'/collegeName']);
 calls.length=0;assert.deepEqual(await readNativeQuestion(read,b,'Q1','wrong'),{q:bank.qnaData.abc,bank});assert.deepEqual(calls,[prefix+'/qnaData/wrong',prefix]);
 assert.deepEqual(nativeCollectionsForIds(bank,b,['Q1','Q1'],{'AIIMS_Deoghar_SURGERY_Q1':true},{}),{bookmarks:{'deoghar/SURGERY/Q1':true},notes:{}});
 assert.equal(validStudyIds(['../x']),false);
});
