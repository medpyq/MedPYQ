import test from 'node:test';
import assert from 'node:assert/strict';
import {createLogoTapSequence,canOpenScheduledTests,attachClipboardShortcut} from './medpyq-scheduled-shortcut.mjs';
test('five rapid taps trigger once; four or slow taps do not',()=>{
 const seq=createLogoTapSequence();assert.deepEqual([0,400,800,1200,1600].map(t=>seq.tap(t)),[false,false,false,false,true]);
 assert.equal(seq.tap(1700),false);assert.equal(seq.tap(6000),false);
 assert.deepEqual([6200,6400,6600,6800].map(t=>seq.tap(t)),[false,false,false,true]);
 seq.tap(7000);seq.reset();assert.deepEqual([7100,7200,7300,7400].map(t=>seq.tap(t)),[false,false,false,false]);
});
test('only verified membership state for admin or unexpired enabled Plus enables shortcut',()=>{
 assert.equal(canOpenScheduledTests({admin:true},100),true);
 assert.equal(canOpenScheduledTests({plus:true,grant:{enabled:true,expiresAt:101}},100),true);
 assert.equal(canOpenScheduledTests({plus:true,grant:{enabled:true,expiresAt:100}},100),false);
 assert.equal(canOpenScheduledTests({plus:true,grant:{enabled:false,expiresAt:101}},100),false);
 assert.equal(canOpenScheduledTests({paid:true,pro:true},100),false);
 assert.equal(canOpenScheduledTests(null,100),false);
});

test('clipboard single click is blocked, fifth eligible click navigates, and ineligible clicks do not',()=>{
 let handler,now=0,opens=0,blocked=0,eligible=true;
 const link={style:{},setAttribute(){},addEventListener(type,fn){handler=fn;},removeEventListener(){}};
 const shortcut=attachClipboardShortcut(link,{allowed:()=>eligible,navigate:()=>opens++,clock:()=>now});
 const tap=()=>{handler({button:0,preventDefault(){blocked++}});now+=250;};
 for(let i=0;i<4;i++)tap();assert.equal(opens,0);tap();assert.equal(opens,1);assert.equal(blocked,5);
 eligible=false;for(let i=0;i<5;i++)tap();assert.equal(opens,1);
 eligible=true;tap();shortcut.reset();for(let i=0;i<4;i++)tap();assert.equal(opens,1);tap();assert.equal(opens,2);
});
