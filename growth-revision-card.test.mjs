import test from 'node:test';
import assert from 'node:assert/strict';
import {readDailyCard,drawDailyCard,wrapCardText} from './growth-share.mjs';
const textBlock=(text,images=[])=>({innerText:text,querySelectorAll:()=>images});
const image=src=>({currentSrc:src,getAttribute:()=>src});
const option=(letter,text)=>({id:'qotd-opt-'+letter,querySelector:()=>textBlock(text)});
function root(answer){
 const question=textBlock('A patient presents with symptoms. Which treatment is appropriate?');
 const img=image('https://example.com/figure.png');
 const options=[option('A','First choice'),option('B','Second choice'),option('C','Third choice'),option('D','Fourth choice')];
 return {style:{display:'block'},dataset:{cardExam:'NEET-PG',cardDate:'2026-12-31',cardAnswer:answer},querySelector:s=>s==='#qotd-stem'?question:img,querySelectorAll:()=>options};
}
function mockCanvas(){
 const ops=[],context={font:'',measureText(text){return{width:text.length*17}},fillText(text,x,y){ops.push({type:'text',text,x,y})},fillRect(x,y,w,h){ops.push({type:'rect',x,y,w,h})},drawImage(img,x,y,w,h){ops.push({type:'image',x,y,w,h})},beginPath(){},moveTo(){},arcTo(){},closePath(){},fill(){},stroke(){}};
 return {width:0,height:0,getContext:()=>context,ops};
}
test('unanswered card copies question and options, never hidden explanation or correct answer',()=>{
 const card=readDailyCard(root(''),textBlock('Private explanation'));
 assert.equal(card.date,'31 Dec 2026');assert.equal(card.exam,'NEET PG');assert.equal(card.answer,'');assert.equal(card.explanation,null);
 assert.equal(card.options.length,4);assert.equal(card.question.images[0],'https://example.com/figure.png');
});
test('answered card includes only the revealed answer and explanation',()=>{
 const card=readDailyCard(root('C'),textBlock('Reason for the correct answer'));
 assert.equal(card.answer,'C');assert.equal(card.explanation.text,'Reason for the correct answer');
 const c=mockCanvas();const result=drawDailyCard(c,card,new Map([['https://example.com/figure.png',{width:600,height:400}]]));
 assert.equal(result.missing,0);assert.ok(c.ops.some(x=>x.text==='CORRECT ANSWER'));
 assert.ok(c.ops.some(x=>x.type==='image'));assert.ok(c.ops.some(x=>x.text==='Reason for the correct answer'));
 assert.ok(c.ops.filter(x=>x.type==='text').every(x=>x.y<c.height));
});
test('unavailable images are visibly acknowledged and no generic card is substituted',()=>{
 const card=readDailyCard(root(''),null),canvas=mockCanvas();
 const r=drawDailyCard(canvas,card,new Map());
 assert.equal(r.missing,1);assert.ok(canvas.ops.some(x=>String(x.text).includes('Image not available')));
 assert.ok(!canvas.ops.some(x=>x.text==='CORRECT ANSWER'));
});
test('long text and unbroken strings wrap without exceeding line width',()=>{
 const ctx=mockCanvas().getContext();const lines=wrapCardText(ctx,'A long line with '+('X'.repeat(130))+'\nNext paragraph',300,'36px test');
 assert.ok(lines.length>4);assert.ok(lines.every(line=>ctx.measureText(line).width<=300));
 const card=readDailyCard(root('C'),textBlock('This explanation contains an extended discussion. '.repeat(40)));
 const c=mockCanvas();drawDailyCard(c,card);
 assert.ok(c.height>1080);assert.ok(c.ops.filter(x=>x.type==='text').every(x=>x.y<c.height));
});
test('unavailable daily question is rejected rather than exporting a meaningless image',()=>{
 const r=root('');r.style.display='none';assert.equal(readDailyCard(r,null),null);
});

import {readFileSync} from 'node:fs';
test('disabled Save card styling never applies opacity to parent question panels',()=>{
 const page=readFileSync(new URL('./index.html',import.meta.url),'utf8');
 assert.match(page,/#view-home #qotd-content,\s*#view-home #qotd-options\s*\{\s*width: 100%; min-width: 0; max-width: 100%;\s*\}/);
 assert.match(page,/\}\s*#qotd-content \[data-growth-download\]:disabled\s*\{\s*opacity: \.65; cursor: wait;\s*\}/);
});
