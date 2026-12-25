import test from 'node:test';
import assert from 'node:assert/strict';
import {planAnswerUpdate,refreshCorrections,readCorrections,indexConcepts,uniqueConceptMembers,findConceptCandidates,canonicalSubject,examFromId,storeHandoff,readHandoff} from './question-sync.mjs';
import {plusEmailKey,hasPlusGrant,advancedStudyAllowed,readPlusGrant} from './roles.mjs';
import {buildFmgePaperCache,validateFmgeCache} from './paper-cache.mjs';

const fixture=(q,examKey='neet-pg',options=['alpha','beta','gamma','delta'])=>({q,uid:q,examKey,stem:'Synthetic question about mitral stenosis',options,ans_key:'A',explanation:'Old explanation'});
for (const [exam,id] of [['neet-pg','N201'],['inicet','IN601'],['upsc-cms','CMS481'],['fmge','F301']]) {
 test(exam+' answer edit synchronizes every subject and paper option order',()=>{
  const q=fixture(id,exam),reordered=fixture(id,exam,['beta','alpha','gamma','delta']);
  const bank={medicine:{0:q},surgery:{10:reordered},pathology:{1:fixture(id+'1',exam)}};
  const {patch,count}=planAnswerUpdate(bank,q,exam,'B','Correct explanation','medicine',123);
  assert.equal(count,2);
  assert.equal(patch['question_banks/'+exam+'/medicine/0/ans_key'],'B');
  assert.equal(patch['question_banks/'+exam+'/surgery/10/ans_key'],'A');
  assert.equal(patch['question_banks/'+exam+'/surgery/10/explanation'],'Correct explanation');
  const entries=Object.entries(patch).filter(([path])=>path.includes('/overrides/')).map(([path,edit])=>({id:path.split('/').at(-1),edit}));
  assert.equal(refreshCorrections([q],exam,entries).questions[0].ans_key,'B');
  assert.equal(refreshCorrections([reordered],exam,entries).questions[0].ans_key,'A');
  assert.equal(refreshCorrections([q],'fmge'===exam?'neet-pg':'fmge',entries).changed,0);
  assert.equal(examFromId(id),exam);
 });
}
test('same ID legacy January aliases and corrected key are shared',()=>{
 const q={...fixture('F1','fmge'),year_paper:'2026 January',exam:'FMGE',legacy_qid:'FMGE2026-JAN-Q1'};
 const legacy={...q,q:'FMGE2026-JAN-Q1',uid:'FMGE2026-JAN-Q1'};
 const {patch}=planAnswerUpdate({medicine:[q],surgery:[legacy]},q,'fmge','C','New','medicine',1);
 assert.equal(patch['question_banks/fmge/surgery/0/ans_key'],'C');
 assert.equal(patch['question_edits/medicine/overrides/FMGE2026-JAN-Q1'].ans_key,'C');
 assert.equal(patch['question_edits/medicine/overrides/F1'].ans_key,'C');
});
test('refuse ambiguous option matches and conflicting corrections',()=>{
 const q=fixture('N1');
 assert.throws(()=>planAnswerUpdate({medicine:[q],surgery:[fixture('N1','neet-pg',['beta','beta','a','b'])]},q,'neet-pg','B','New','medicine'));
 const entries=[{id:'N1',edit:{ans_key:'B',updatedAt:10}},{id:'N1',edit:{ans_key:'C',updatedAt:10}}];
 assert.equal(refreshCorrections([q],'neet-pg',entries).issues,1);
 assert.equal(refreshCorrections([q],'neet-pg',entries).questions[0].ans_key,'A');
});
test('latest correction wins and unavailable maps are reported',async()=>{
 const q=fixture('N1');
 const result=await readCorrections(async subject=>{if(subject==='medicine')return {N1:{ans_key:'B',updatedAt:2}};if(subject==='surgery')return {N1:{ans_key:'A',updatedAt:1}};throw Error('Denied');},['medicine','surgery','pathology']);
 assert.deepEqual(result.failed,['pathology']);
 assert.equal(refreshCorrections([q],'neet-pg',result.entries).questions[0].ans_key,'B');
});
test('concept links are reciprocal and separate overlapping concepts; missing cards do not exist',()=>{
 const clusters={one:{qids:['N1','IN1','CMS1']},two:{qids:['IN1','F1']}};
 const index=indexConcepts(clusters,{IN1:['two']});
 assert.deepEqual(index.N1,['one']);assert.deepEqual(index.IN1,['two','one']);assert.deepEqual(index.F1,['two']);
 const map=new Map([['N1',fixture('N1')],['IN1',fixture('IN1','inicet')]]);
 assert.deepEqual(uniqueConceptMembers(['N1','bad','IN1','N1'],id=>map.get(id)),['N1','IN1']);
 assert.deepEqual(findConceptCandidates(fixture('N1'),[fixture('N1'),fixture('IN1','inicet'),fixture('CMS1','upsc-cms')],'mitral stenosis').map(x=>x.id).sort(),['CMS1','IN1']);
});
test('Plus is verified, time-limited and never admin authority',async()=>{
 const email='Member.Example@example.com',user={email,emailVerified:true};
 const key=plusEmailKey(email);
 assert.ok(!/[.#$\[\]/]/.test(key));
 assert.equal(hasPlusGrant(user,{email:email.toLowerCase(),enabled:true,expiresAt:Date.now()+86400000}),true);
 assert.equal(hasPlusGrant({...user,emailVerified:false},{email:email.toLowerCase(),enabled:true,expiresAt:Date.now()+86400000}),false);
 assert.equal(await readPlusGrant(user,async()=>({email:email.toLowerCase(),enabled:false,expiresAt:Date.now()+86400000})),false);
 assert.equal(hasPlusGrant(user,{email:email.toLowerCase(),enabled:true,expiresAt:Date.now()-1}),false);
 assert.equal(await readPlusGrant(user,async()=>{throw Error('Permission denied');}),false);
 assert.equal(advancedStudyAllowed({pro:true,plus:true}),true);
 assert.equal(advancedStudyAllowed({pro:false,plus:true}),false);
 assert.equal(advancedStudyAllowed({pro:true,plus:false}),false);
 assert.equal(advancedStudyAllowed({admin:true}),true);
});
test('FMGE per-paper cache has exact range and rejects incomplete or wrong sessions',()=>{
 const bank={medicine:Array.from({length:300},(_,i)=>({...fixture('F'+(i+301),'fmge'),exam:'FMGE',year_paper:'2025 July'}))};
 const records=buildFmgePaperCache(bank);
 assert.equal(records.length,16);
 const p=records.find(p=>p.session==='july-2025'&&p.part===2);
 assert.equal(p.count,150);assert.equal(validateFmgeCache(p,'july-2025',2)[0].q,'F451');
 assert.equal(validateFmgeCache({...p,count:149},'july-2025',2),null);
 assert.equal(validateFmgeCache(p,'july-2025',1),null);
 assert.equal(validateFmgeCache({...p,questions:p.questions.map(q=>({...q,bankSubject:'__proto__'}))},'july-2025',2),null);
});
test('WebView handoff survives loss of session storage without leaking between accounts',()=>{
 const storage=()=>{const m=new Map();return{setItem:(k,v)=>m.set(k,v),getItem:k=>m.get(k),removeItem:k=>m.delete(k)};};
 const session=storage(),local=storage();
 storeHandoff(session,local,{uid:'u1',questions:[fixture('N1')],config:{testId:'test'}});
 assert.equal(readHandoff(storage(),local,'u1').config.testId,'test');
 assert.equal(readHandoff(session,local,'u2'),null);
 assert.equal(readHandoff(session,local,'u1',Date.now()+86400001),null);
 assert.equal(canonicalSubject('PSM'),'cfm');
 assert.equal(canonicalSubject('Pediatrics'),'paediatrics');
 assert.equal(canonicalSubject('Anesthesiology'),'anaesthesia');
});
