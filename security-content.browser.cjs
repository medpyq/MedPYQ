'use strict';
const {chromium}=require('playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage();await page.setContent('<base href="https://medpyq.com/">');
  const html=await page.evaluate(async code=>{
   const mod=await import(URL.createObjectURL(new Blob([code],{type:'text/javascript'})));
   return mod.safeContent('<table><tr><td rowspan="2"><b>Medical finding</b></td></tr></table><img src="https://example.org/a.webp" onerror="window.bad=1"><a href="javascript:alert(1)">link</a><svg onload="window.bad=1"></svg><script>window.bad=1</script><iframe src="https://example.org"></iframe>');
  },fs.readFileSync(require('node:path').join(__dirname,'safe-content.mjs'),'utf8'));
  assert.match(html,/<table>/);assert.match(html,/<b>Medical finding<\/b>/);assert.match(html,/rowspan="2"/);assert.match(html,/src="https:\/\/example.org\/a.webp"/);assert.doesNotMatch(html,/onerror|javascript:|svg|script|iframe/);
  await page.setContent(html);assert.equal(await page.evaluate(()=>window.bad),undefined);
  console.log('Rich content formatting and injection regression passed');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
