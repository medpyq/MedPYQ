import test from 'node:test';
import assert from 'node:assert/strict';
import {heroMentorMessage,givenName,GUEST_WELCOME} from './hero-mentor.mjs';
const at=(hour,day=1)=>new Date(2026,11,day,hour);
const user={signedIn:true,name:'Pankaj Kumar'};
const message=(state,hour=10,day=1)=>heroMentorMessage({...user,...state},at(hour,day));
test('guests see exactly the original introduction, never a personal message',()=>{
 for(let i=1;i<=40;i++)for(const hour of [3,9,14,20,23])
 assert.equal(heroMentorMessage({signedIn:false,name:'Pankaj',due:5,latestResult:'wrong'},at(hour,i)),GUEST_WELCOME);
 assert.equal(GUEST_WELCOME,'Practise previous-year questions, learn from your mistakes and revise for NEET PG, INI-CET, FMGE and UPSC CMS.');
});
test('recall tiers take precedence over streak and background mistakes',()=>{
 for(let i=1;i<=40;i++)for(const due of [1,4,20])
 assert.equal(message({due,streak:9,wrong:5},10,i),message({due},10,i));
 assert.notEqual(message({due:1}),message({due:4}));
 assert.notEqual(message({due:4}),message({due:20}));
});
test('recent results take priority over recall, streak and errors',()=>{
 for(let i=1;i<=40;i++)for(const latestResult of ['wrong','correct'])
 assert.equal(message({due:22,streak:9,wrong:5,latestResult},10,i),message({latestResult},10,i));
});
test('late night prioritises rest for every state',()=>{
 for(let i=1;i<=40;i++)for(const hour of [0,3,23]){
 const expected=message({},hour,i);
 assert.equal(message({due:20,streak:15,wrong:4,latestResult:'wrong'},hour,i),expected);
 assert.match(expected,/rest|recover|recharge|sleep|off duty|stop|closing this tab|night shift/i);
 }
});
test('history and streak priorities are preserved',()=>{
 for(let i=1;i<=40;i++){
 assert.equal(message({wrong:2,streak:4},15,i),message({wrong:2},15,i));
 assert.equal(message({due:0,streak:9},15,i),message({streak:9},15,i));
 assert.notEqual(message({streak:4},15,i),message({streak:9},15,i));
 }
});
test('all 174 messages are reachable, stable during a day and fit a short hero',()=>{
 const cases=[[{},3],[{latestResult:'wrong'},10],[{latestResult:'correct'},10],[{due:1},10],[{due:4},10],[{due:20},10],[{wrong:2},10],[{streak:9},10],[{streak:4},10],[{},9],[{},14],[{},20]];
 const all=new Set();
 for(const [state,hour] of cases){
 const set=new Set();
 for(let i=1;i<=40;i++){
 const line=message(state,hour,i);
 set.add(line);all.add(line);
 assert.equal(line,message(state,hour,i));
 assert.ok(line.length<=120);
 assert.doesNotMatch(line,/\{(?:name|due|streak)\}|undefined|null/);
 }
 assert.ok(set.size>=12);
 }
 assert.equal(all.size,174);
});
test('names are optional, first-name only, and email/malformed values are excluded',()=>{
 assert.equal(givenName('student@example.com'),'');
 assert.equal(givenName('<script>'),'');
 assert.equal(givenName(' Pankaj Kumar '),'Pankaj');
 assert.equal(givenName('आरव कुमार'),'आरव');
 for(let i=1;i<=40;i++){
 assert.doesNotMatch(message({name:'student@example.com'},9,i),/@|,\s*[.?!]/);
 assert.doesNotMatch(message({},9,i),/Kumar/);
 }
 assert.ok(Array.from({length:40},(_,i)=>message({},9,i+1)).some(x=>x.includes('Pankaj')));
});
