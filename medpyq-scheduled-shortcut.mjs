// A navigation shortcut only; the destination still authorizes every request.
export function createLogoTapSequence({required=5,windowMs=3000}={}){
 let first=null,count=0;
 function reset(){first=null;count=0;}
 return {reset,tap(now){
  if(!Number.isFinite(now)){reset();return false;}
  if(first===null||now<first||now-first>windowMs){first=now;count=1;}else count++;
  if(count<required)return false;
  reset();return true;
 }};
}
export function canOpenScheduledTests(membership,now=Date.now()){
 return membership?.admin===true||(membership?.plus===true&&membership.grant?.enabled===true&&Number.isFinite(membership.grant.expiresAt)&&membership.grant.expiresAt>now);
}

/** Install the five-activation gesture only on the existing Combined Study clipboard. */
export function attachClipboardShortcut(link,{allowed,navigate,clock=()=>performance.now()}){
 const taps=createLogoTapSequence();
 link.style.touchAction='manipulation';
 link.title='Tap five times to open Test Series';
 link.setAttribute('aria-label','Open Test Series with five taps or activations');
 const handler=event=>{
  event.preventDefault();
  if(event.button!==0||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey){taps.reset();return;}
  if(!allowed()){taps.reset();return;}
  if(taps.tap(clock()))navigate();
 };
 link.addEventListener('click',handler);
 return {reset:taps.reset,dispose(){link.removeEventListener('click',handler);}};
}
if(typeof document!=='undefined'){
 const link=document.querySelector('.combined-test-link[href="combined-tests.html"]');
 if(link){
  const shortcut=attachClipboardShortcut(link,{
   // The containing app becomes visible only after its own membership check.
   // The test page and callable still independently enforce access.
   allowed:()=>{const app=document.getElementById('app'),role=document.getElementById('role');return !!app&&!app.hidden&&['Admin','Plus'].includes(role?.textContent.trim());},
   navigate:()=>location.assign('combined-tests.html')
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)shortcut.reset();});
 }
}
