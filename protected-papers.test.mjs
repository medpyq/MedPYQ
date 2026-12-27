import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PROTECTED_PAPERS,paperDescriptor,paperPath,loadProtectedPaper} from './protected-papers.mjs';
test('stable catalog IDs, database keys and question counts',()=>{
 assert.equal(PROTECTED_PAPERS.length,26);assert.equal(new Set(PROTECTED_PAPERS.map(p=>p.file)).size,26);
 assert.equal(PROTECTED_PAPERS.reduce((n,p)=>n+p.count,0),5020);
 assert.equal(paperPath('neet-pg-mock-1.json'),'protected_test_papers/neet-pg/neet-pg-mock-1');
 for(const p of PROTECTED_PAPERS){assert.equal(paperDescriptor(p.file),p);assert.match(paperPath(p.file),/^protected_test_papers\/[a-z-]+\/[a-z0-9-]+$/);}
});
test('read only exact protected location; preserve original payload, ordering, images and option arrays',async()=>{
 const file='cms-2023-part1-test.json',questions=Array.from({length:120},(_,i)=>({q:'Q'+i,uid:'UID'+i,options:['A','B','C','D'],img:i===0?'https://example.com/image.webp':'',explanation:'<ul><li>Example</li></ul>',ans_key:'A',extra:null}));
 const record={file,count:120,payload:JSON.stringify(questions)};
 assert.deepEqual(await loadProtectedPaper(file,async path=>{assert.equal(path,paperPath(file));return record;}),questions);
 for(const data of [null,{...record,file:'other.json'},{...record,count:119},{...record,payload:'bad'},{...record,payload:'[]'}])await assert.rejects(loadProtectedPaper(file,async()=>data));
 await assert.rejects(loadProtectedPaper(file,async()=>{throw Error('Permission denied');}),/Permission denied/);
 for(const name of ['../secret.json','other.json','https://example.com/a.json',''])await assert.rejects(loadProtectedPaper(name,()=>{throw Error('Unexpected read');}),/Unknown exam paper/);
});
