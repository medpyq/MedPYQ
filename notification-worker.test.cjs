// Run with: node --test notification-worker.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
function worker(origin){
  const listeners={},shown=[],opened=[];
  let background;
  const context={URL,console:{log(){}},importScripts(){},firebase:{initializeApp(){},messaging(){return{onBackgroundMessage(fn){background=fn;}}}},clients:{openWindow(url){opened.push(url);return Promise.resolve();}},self:{location:{href:origin+'/sw.js'},registration:{showNotification(title,options){shown.push({title,options});return Promise.resolve();}},addEventListener(name,fn){listeners[name]=fn;}}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'sw.js'),'utf8'),context);
  return {shown,opened,background,click(data){let stopped=false;listeners.notificationclick({notification:{data,close(){}},stopImmediatePropagation(){stopped=true;},waitUntil(){}});return stopped;}};
}
test('legacy and relative recall URLs land at canonical domain, branded icon and original count',async()=>{
  const w=worker('https://medpyq.github.io');
  for(const url of ['https://medpyq.github.io/recall-engine.html','recall-engine.html','https://medpyq.com/recall-engine.html']){
    await w.background({data:{title:'MedPYQ',body:'5 questions due',url}});
    const {options}=w.shown.at(-1);
    assert.equal(options.body,'5 questions due');
    assert.equal(options.icon,'https://medpyq.com/favicon.png');
    assert.equal(options.badge,options.icon);
    assert.equal(options.data.url,'https://medpyq.com/recall-engine.html');
    assert.equal(w.click(options.data),true);
    assert.equal(w.opened.at(-1),options.data.url);
  }
});
test('handles already delivered legacy notifications and preserves query strings',()=>{
  const w=worker('https://medpyq.github.io');
  assert.equal(w.click({url:'https://medpyq.github.io/recall-engine.html?mode=due'}),true);
  assert.equal(w.opened[0],'https://medpyq.com/recall-engine.html?mode=due');
  assert.equal(w.click({FCM_MSG:{fcmOptions:{link:'https://medpyq.github.io/recall-engine.html'}}}),true);
});
test('unrelated payment notification stays on its intended page',async()=>{
  const w=worker('https://medpyq.com');
  await w.background({data:{url:'admin-payments.html',body:'Payment approval'}});
  assert.equal(w.shown[0].options.data.url,'https://medpyq.com/admin-payments.html');
  assert.equal(w.click({FCM_MSG:{fcmOptions:{link:'https://medpyq.com/admin-payments.html'}}}),false);
});
