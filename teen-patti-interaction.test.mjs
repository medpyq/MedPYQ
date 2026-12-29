import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const paths=['viewer.html'];
for(const path of paths){
const med=path==='viewer.html',pre=med?'TP':'MPP',source=fs.readFileSync(path,'utf8');
const code=source.slice(source.indexOf('window.'+pre+'_attachFanInteractions = function()'),source.indexOf('window.'+pre+'_setAdminTopFilter'));
class E{
  constructor(){this.children=[];this.handlers={};this.dataset={};this.style={removeProperty(k){delete this[k]},setProperty(k,v){this[k]=v}};this.classes=new Set;this.classList={toggle:(k,v)=>v?this.classes.add(k):this.classes.delete(k),add:k=>this.classes.add(k),remove:k=>this.classes.delete(k)};this.clientWidth=300;this.top=0;this.inert=false;this.selector=''}
  matches(q){return q.split(',').includes(this.selector)} getBoundingClientRect(){return {top:this.top}}
  addEventListener(t,f){this.handlers[t]=f} setAttribute(k,v){this[k]=v} set innerHTML(x){this.children=Array.from({length:x.includes('aria-live')?3:2},()=>new E)} get lastElementChild(){return this.children.at(-1)} prepend(x){this.head=x} after(x){this.controls=x} querySelectorAll(q){return q==='.tp-patti'?this.cards:this.stages} closest(){return this} focus(){} hasPointerCapture(){return false} setPointerCapture(){} emit(t,extra={}){this.handlers[t]?.({target:this,isPrimary:true,button:0,pointerId:1,clientX:0,clientY:0,cancelable:true,preventDefault(){},...extra})}}
function setup(n,start=0){
const panel=new E,stage=new E;stage.dataset.deckKey='main';stage.cards=Array.from({length:n},(_,i)=>Object.assign(new E,{dataset:{qid:'Q'+i,cardColor:['blue','gold','purple'][i]}}));panel.stages=[stage];
const host=new E,header=new E,background=new E;header.selector='.ud-card-top';host.top=20;background.top=100;host.children=[header,panel,background];panel.parentElement=host;
const state={fanViewOpen:true,fanPosMap:{main:start}};let time=100,updates=[],renders=0,nextTimer=1;const timers=new Map();
const window={ [med?'deckState':'MPP_state']:state,[pre+'_updateStageActiveCard'](st,p){state.fanPosMap.main=p;updates.push(p)},[med?'UD_renderCard':'renderDeckCard'](){renders++}};
const document={querySelector:()=>panel,getElementById:()=>null,createElement:()=>new E,head:{append(){}}};
vm.runInNewContext(code,{window,document,performance:{now:()=>time},setTimeout:(fn,ms)=>{const id=nextTimer++;timers.set(id,{fn,ms});return id;},clearTimeout:id=>timers.delete(id)});window[pre+'_attachFanInteractions']();
return {stage,panel,host,header,background,state,updates,advance:(ms=600)=>time+=ms,flush:()=>{let guard=0;while(timers.size){if(guard++>20)throw Error("runaway momentum");const [id,{fn,ms}]=timers.entries().next().value;timers.delete(id);time+=ms;fn();}},get renders(){return renders}};
}
test(path+' swipe tracks, navigates, suppresses tap and respects boundaries',()=>{
 const x=setup(3),{stage,state}=x,card=stage.cards[0];
 stage.emit('pointerdown',{target:card});stage.emit('pointermove',{clientX:-95});assert.match(card.style.transform,/translate3d\(-95px/);stage.emit('pointerup',{clientX:-95});assert.deepEqual(x.updates,[1]);assert.equal(card.style.transform,'');stage.emit('click',{target:card});assert.equal(x.renders,0);
 x.advance();stage.controls.children[2].emit('click');assert.deepEqual(x.updates,[1,2]);assert.equal(stage.controls.children[2].disabled,true);
 stage.emit('pointerdown',{target:stage.cards[2]});stage.emit('pointermove',{clientX:-120});stage.emit('pointerup',{clientX:-120});assert.deepEqual(x.updates,[1,2]);
 x.advance();stage.emit('click',{target:stage.cards[2]});assert.equal(state.overrideQid,'Q2');assert.equal(state.fanViewOpen,false);assert.equal(x.renders,1);
});
test(path+' single card, vertical scroll, close and color preservation',()=>{
 const x=setup(1),{stage,panel,state}=x,card=stage.cards[0];assert.equal(stage.controls.children[0].disabled,true);assert.equal(stage.controls.children[2].disabled,true);
 stage.emit('pointerdown',{target:card});stage.emit('pointermove',{clientX:10,clientY:90});stage.emit('pointerup',{clientX:10,clientY:90});stage.emit('click',{target:card});assert.equal(x.renders,0);assert.equal(card.dataset.cardColor,'blue');panel.head.lastElementChild.emit('click');assert.equal(state.fanViewOpen,false);
});
test(path+' native finger swipe survives child pointer-capture loss and switches cards',()=>{
 const x=setup(3),{stage}=x,card=stage.cards[0];let prevented=0;
 const t=(x,y)=>({identifier:9,clientX:x,clientY:y});
 stage.emit('pointerdown',{target:card,pointerType:'touch'});
 stage.emit('touchstart',{target:card,touches:[t(140,80)]});
 stage.emit('touchmove',{target:card,touches:[t(65,85)],preventDefault(){prevented++}});
 assert.match(card.style.transform,/translate3d\(-75px/);
 stage.emit('lostpointercapture',{target:card,pointerType:'touch'});
 stage.emit('touchend',{target:card,changedTouches:[t(40,85)],preventDefault(){prevented++}});
 assert.deepEqual(x.updates,[1]);assert.ok(prevented>=2);
 stage.emit('click',{target:card});assert.equal(x.renders,0);
 x.advance();
 stage.emit('touchstart',{target:stage.cards[1],touches:[t(40,80)]});
 stage.emit('touchend',{target:stage.cards[1],changedTouches:[t(125,81)]});
 assert.deepEqual(x.updates,[1,0]);
});
test(path+' vertical touch scroll and cancelled gestures never advance',()=>{
 const x=setup(2),{stage}=x,card=stage.cards[0];let prevented=0;
 const t=(x,y)=>({identifier:1,clientX:x,clientY:y});
 stage.emit('touchstart',{target:card,touches:[t(100,100)]});
 stage.emit('touchmove',{target:card,touches:[t(105,180)],preventDefault(){prevented++}});
 stage.emit('touchend',{target:card,changedTouches:[t(105,190)],preventDefault(){prevented++}});
 assert.equal(prevented,0);assert.deepEqual(x.updates,[]);
 stage.emit('touchstart',{target:card,touches:[t(100,100)]});
 stage.emit('touchmove',{target:card,touches:[t(30,100)]});
 stage.emit('touchcancel');assert.equal(card.style.transform,'');assert.deepEqual(x.updates,[]);
});
test(path+' tall playing-card proportions and explicit touch movement retained',()=>{
 assert.match(code,/min-height:360px/);
 assert.match(code,/touchmove.*=>/);
 assert.match(code,/passive:false/);
});
test(path+' floating overlay preserves unchanged original question background and restores interaction',()=>{
 const x=setup(2);
 assert.match(code,/tp-parent-overlay\.tp-study-panel \{position:absolute!important/);
 assert.match(code,/background:transparent!important/);
 assert.doesNotMatch(code,/tp-overlay-host[^\n]*display:none/);
 assert.equal(x.panel.style['--tp-overlay-top'],'80px');
 assert.equal(x.background.inert,true);assert.equal(x.header.inert,false);
 assert.equal(x.background.style.display,undefined);assert.equal(x.background.style.opacity,undefined);assert.equal(x.background.style.filter,undefined);
 x.panel.emit('click');assert.equal(x.background.inert,false);assert.equal(x.state.fanViewOpen,false);
});
test(path+' fast flick travels multiple cards in order; slower swipe moves only one',()=>{
 const x=setup(24,6),{stage}=x;
 const t=(x,y)=>({identifier:1,clientX:x,clientY:y});
 stage.emit('touchstart',{target:stage.cards[6],touches:[t(200,80)]});x.advance(45);
 stage.emit('touchmove',{target:stage.cards[6],touches:[t(100,80)]});x.advance(15);
 stage.emit('touchend',{target:stage.cards[6],changedTouches:[t(60,80)]});
 assert.equal(x.updates[0],7);assert.equal(stage.classes.has('tp-spinning'),true);
 x.flush();assert.deepEqual(x.updates,[7,8,9,10]);assert.equal(x.state.fanPosMap.main,10);
 stage.emit('touchstart',{target:stage.cards[10],touches:[t(80,80)]});x.advance(350);
 stage.emit('touchmove',{target:stage.cards[10],touches:[t(165,80)]});x.advance(35);
 stage.emit('touchend',{target:stage.cards[10],changedTouches:[t(165,80)]});x.flush();
 assert.equal(x.state.fanPosMap.main,9);assert.equal(x.updates.length,5);
});
test(path+' maximum momentum bounded, reversals cancel and deck endpoints clamp',()=>{
 const x=setup(24,15),{stage}=x;
 const t=(x,y)=>({identifier:1,clientX:x,clientY:y});
 stage.emit('touchstart',{target:stage.cards[15],touches:[t(280,80)]});x.advance(25);
 stage.emit('touchend',{target:stage.cards[15],changedTouches:[t(20,80)]});x.flush();
 assert.equal(x.state.fanPosMap.main,23);assert.equal(x.updates.length,8);
 stage.emit('touchstart',{target:stage.cards[23],touches:[t(30,80)]});x.advance(25);
 stage.emit('touchend',{target:stage.cards[23],changedTouches:[t(290,80)]});assert.equal(x.state.fanPosMap.main,22);
 stage.controls.children[2].emit('click');x.flush();assert.equal(x.state.fanPosMap.main,23);
});
test(path+' four nearby exam-color wings on each side and transparent unclipped panel',()=>{
 const x=setup(24,12);
 assert.equal(x.stage.cards[8].dataset.tpFar,'false');assert.equal(x.stage.cards[16].dataset.tpFar,'false');
 assert.equal(x.stage.cards[7].dataset.tpFar,'true');assert.equal(x.stage.cards[17].dataset.tpFar,'true');
 assert.match(code,/tp-parent-overlay\.tp-study-panel[^\n]*overflow:visible!important/);
 assert.match(source,/const wing = Math.min\(d,4\)/);
 assert.match(source,/sign\*wing\*9/);
});
}
