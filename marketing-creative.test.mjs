import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanText,wrapLines,creativeLayout,captionFor} from './marketing-creative.mjs';
const q={title:'FMGE · 2025 July',subject:'Physiology',date:'2026-12-31',stem:'Among the following options, which of them is present in the least concentration in intracellular fluid (ICF)?',options:['Calcium','Magnesium','Potassium','Protein']};
test('cleanup and line breaking never put a newline or invisible artifact in a drawn line',()=>{
 assert.equal(cleanText('Calcium\u200b\uFFFD\u000D Magnesium'),'Calcium Magnesium');
 assert.ok(wrapLines('An unusuallylongwordthatmustbreakcleanly',120,32).length>1);
 for(const x of creativeLayout({...q,stem:q.stem+'\uFFFC'}).items.filter(x=>x.kind==='text'))assert.doesNotMatch(x.text,/[\r\n\uFFFC\uFFFD]/);
});
test('four separate options, correct attribution, CTA, and no answer reveal',()=>{
 const layout=creativeLayout({...q,answer:0,explanation:'NEVER EXPOSE THIS'});
 assert.equal(layout.width,1080);assert.equal(layout.height,1920);
 const lines=layout.items.filter(x=>x.kind==='text').map(x=>x.text);
 for(const s of ['A','B','C','D',...q.options,q.title,'medpyq.com/quiz'])assert.ok(lines.includes(s),s);
 assert.ok(!lines.some(s=>s.includes('NEVER EXPOSE')));
 assert.doesNotMatch(captionFor(q),/Correct answer|NEVER EXPOSE/);
});
test('dense maximum-length input stays in the safe area or explicitly refuses; no overflow',()=>{
 const large={...q,title:'UPSC CMS · 2025 Part one long examination paper reference',stem:('Clinical scenario with longer words and quantities. ').repeat(5).slice(0,240),options:Array.from({length:4},(_,i)=>('Option '+i+' with a detailed clinical description and qualifiers').slice(0,60))};
 const layout=creativeLayout(large);
 for(const i of layout.items.filter(i=>i.kind==='box'&&i.x!==0))assert.ok(i.x+i.w<=935&&i.y+i.h<=1640);
 for(const i of layout.items.filter(i=>i.kind==='text'))assert.ok(i.x>=104&&i.y>=185&&i.y+i.size<1615);
});
test('every currently approved challenge fits and captions preserve channel-specific CTA',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {validatePool,paperLabel}=await import('./approved-quiz.mjs');
 const pool=validatePool(JSON.parse(await readFile(new URL('./approved-quizzes.json',import.meta.url),'utf8')));
 for(const q of pool)assert.doesNotThrow(()=>creativeLayout({...q,title:paperLabel(q.appearances[0])}),q.date);
 assert.match(captionFor(q,'instagram'),/Open medpyq.com\/quiz and choose/);
 assert.match(captionFor(q,'facebook'),/utm_source=facebook/);
});
