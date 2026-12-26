// Run from an authenticated MedPYQ Cloud Shell; only reads registry and writes reviewed concept overrides.
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
const project='medpyq-elearning';
function firebase(args){const r=spawnSync('firebase',[...args,'--project',project],{encoding:'utf8',maxBuffer:128*1024*1024});if(r.status!==0)throw Error(r.stderr||'Firebase command failed');return r.stdout;}
const registry=JSON.parse(firebase(['database:get','/teen_patti_registry/questions']));
if(process.argv[2]==='--apply'){
 const input=JSON.parse(readFileSync(process.argv[3],'utf8'));
 if(!input||Array.isArray(input)||typeof input!=='object')throw Error('Expected object keyed by registry key');
 const aspects=new Set('anatomy physiology mechanism pathogenesis clinical_features diagnosis investigation classification prognosis treatment adverse_effect prevention epidemiology pathology microbiology pharmacology procedure complication interpretation genetics definition other'.split(' '));
 for(const [key,v] of Object.entries(input)){
  if(!registry[key]||!v||!Array.isArray(v.concepts)||v.concepts.length>6||v.concepts.some(c=>!c||typeof c.entity!=='string'||!c.entity.trim()||c.entity.length>120||typeof c.focus!=='string'||!c.focus.trim()||c.focus.length>160||!aspects.has(c.aspect)||!['high','uncertain'].includes(c.confidence)))throw Error('Invalid review: '+key);
 }
 if(!Object.keys(input).length)throw Error('Empty review');
 if(process.argv[4]!=='--confirm')throw Error('Review JSON first, then repeat with --confirm');
 const patch=Object.fromEntries(Object.entries(input).map(([key,v])=>[key,{concepts:v.concepts,excluded:v.excluded===true}]));
 const file='teen-patti-reviewed.patch.json';writeFileSync(file,JSON.stringify(patch));firebase(['database:update','/teen_patti_reviews',file,'--force']);console.log('Saved '+Object.keys(patch).length+' overrides. They take effect on next refresh.');
}else{
 const subject=process.argv[2],offset=Math.max(0,Number(process.argv[3])||0),limit=Math.min(50,Math.max(1,Number(process.argv[4])||20));
 const all=Object.entries(registry).filter(([,v])=>v.status!=='linked'&&v.status!=='excluded'&&(!subject||v.subjects?.includes(subject)));
 const rows=all.slice(offset,offset+limit).map(([key,v])=>({key,...v,candidateQuestions:(v.suggestions||[]).map(s=>({key:s.key,stem:registry[s.key]?.stem,answer:registry[s.key]?.answer}))}));
 const prompt="For each question include concepts: [{\"entity\":\"mitral stenosis\",\"aspect\":\"clinical_features\",\"focus\":\"opening snap timing\",\"confidence\":\"high\"}]. Use 1–3 specific learning objectives, up to 6 for multipart theory. Entity = standard medical diagnosis, drug, organism, structure or process; aspect must be one of: anatomy, physiology, mechanism, pathogenesis, clinical_features, diagnosis, investigation, classification, prognosis, treatment, adverse_effect, prevention, epidemiology, pathology, microbiology, pharmacology, procedure, complication, interpretation, genetics, definition, other. Focus = short standard phrase for exactly what is tested, not the chapter or generic disease overview. Prefer consistent full terminology (e.g. \"myocardial infarction\", not \"MI\"); do not invent concept IDs or related QIDs, or confuse distractors with tested concepts. Use confidence \"uncertain\" or [] if ambiguous, missing image/answer, or OCR is unclear. For repeated exact concepts use identical entity/aspect/focus. For example: Child-Pugh score for liver cirrhosis = entity \"liver cirrhosis\", aspect \"prognosis\", focus \"child pugh score\"; cirrhosis treatment is a different concept. Preserve source question text, question ID, options, answer and tags; never write fabricated source details. If the paper exceeds output limits, complete a small consecutive batch and stop at a complete record; do not silently skip questions."+' Return only a JSON object keyed by the supplied registry keys, each value {"concepts":[...]}. Never invent keys or force a match. If evidence is insufficient use uncertain. Include candidate keys only if you actually classify them into the identical precise concept.\n'+JSON.stringify(rows,null,2);
 writeFileSync('teen-patti-review-prompt.txt',prompt);console.log('Exported '+rows.length+' of '+all.length+' review rows to teen-patti-review-prompt.txt. Review the returned JSON before applying.');
}
