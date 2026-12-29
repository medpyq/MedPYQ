import test from 'node:test';
import assert from 'node:assert/strict';
import {refreshCounts,examQuestions} from './curriculum-ui.mjs';
function picker(kind,unit,chapter){
 const row={dataset:{unitCount:unit,chapterCount:chapter},textContent:'initial'};
 const total={textContent:'initial'};
 const group={dataset:{unit},querySelector(selector){assert.equal(selector,'summary .curriculum-count');return total;}};
 const root={dataset:{pickerKind:kind},matches(s){assert.equal(s,'.curriculum-picker');return true;},querySelectorAll(s){switch(s){case '.curriculum-picker':return [];case '[data-chapter-count]':return [row];case '.curriculum-group':return [group];default:throw Error('Unexpected selector: '+s);}}};
 return {root,row,total};
}
const questions=[{year:'NEET-PG · 2025',chapterGroups:[{unit:'Hernia & Abdominal Wall',chapter:'Hernia'}]},{year:'NEET-PG · 2025',chapterGroups:[{unit:'Hernia & Abdominal Wall',chapter:'Hernia'}]}];
test('counts refresh without interpolated selectors and only update the requested picker',()=>{
 const c=picker('chapter','Hernia & Abdominal Wall','Hernia'),e=picker('exam','NEET-PG','NEET-PG · 2025');
 const container={querySelectorAll(s){assert.equal(s,'.curriculum-picker');return [c.root,e.root];}};
 refreshCounts(container,questions);assert.equal(c.row.textContent,'2');assert.equal(c.total.textContent,'2');assert.equal(e.row.textContent,'initial');
 refreshCounts(container,examQuestions(questions.slice(0,1)),'exam');assert.equal(e.row.textContent,'1');assert.equal(e.total.textContent,'1');assert.equal(c.row.textContent,'2');
 refreshCounts(c.root,[]);assert.equal(c.row.textContent,'0');assert.equal(c.total.textContent,'0');
});
