// Offline only: no network, credentials, or Firebase writes.
import {readFile,writeFile,realpath,readdir,stat} from 'node:fs/promises';
import {resolve,dirname,relative,isAbsolute} from 'node:path';
import {createHash} from 'node:crypto';
import {PROTECTED_PAPERS,validatePaperQuestions} from './protected-papers.mjs';
const [sourceArg,outputArg,...extra]=process.argv.slice(2);
if(!sourceArg||!outputArg||extra.length)throw Error('Usage: node prepare-protected-papers.mjs LEGACY_CHECKOUT PRIVATE_OUTPUT.json');
const source=await realpath(sourceArg),outParent=await realpath(dirname(resolve(outputArg))),output=resolve(outParent,resolve(outputArg).split('/').at(-1));
const inside=(parent,child)=>{const rel=relative(parent,child);return rel===''||(!rel.startsWith('..'+'/')&&rel!=='..'&&!isAbsolute(rel));};
if(inside(source,output)||inside(await realpath(process.cwd()),output))throw Error('Output must be outside both checkouts');
if(!(await stat(outParent)).isDirectory())throw Error('Private output directory required');
const expected=PROTECTED_PAPERS.map(p=>p.file).sort();
const found=(await readdir(source)).filter(n=>/^(?:cms-|inicet-|neet-pg-|neetpg-).+\.json$/.test(n)).sort();
if(JSON.stringify(found)!==JSON.stringify(expected))throw Error('Unexpected source paper inventory');
const bank={};let total=0;
for(const p of PROTECTED_PAPERS){
 const payload=await readFile(resolve(source,p.file),'utf8');
 if(Buffer.byteLength(payload)>9_000_000)throw Error('Paper exceeds safe string limit: '+p.file);
 const questions=validatePaperQuestions(JSON.parse(payload),p.count);
 const sha256=createHash('sha256').update(payload).digest('hex');
 (bank[p.exam]||={})[p.key]={file:p.file,count:questions.length,payload,sha256};
 total+=questions.length;
}
await writeFile(output,JSON.stringify(bank),{flag:'wx',mode:0o600});
console.log('Prepared '+PROTECTED_PAPERS.length+' papers, '+total+' questions. Private output only; no upload performed.');
