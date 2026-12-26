/* Pointer feedback only — no synthetic clicks, gesture interception or navigation. */
(()=>{
 const root=document.documentElement;
 const touchQuery=matchMedia('(hover: none), (pointer: coarse)');
 root.classList.toggle('medpyq-touch-input',touchQuery.matches);
 const selector='button,a[href],a[onclick],summary,label[for],label:has(input[type=checkbox]),label:has(input[type=radio]),[role=button],input[type=button],input[type=submit],input[type=reset],.ud-option,.option-lbl,.opt-row,.ud-nav-item,.ms-label,.ud-chk-row,.checks label,.exam-option,.dropdown-option,.dropdown-selected,.subject-card,.medpyq-card,.test-card,.nav-item,.grid-card,.stat-card,[onclick]';
 const ignored='.ud-backdrop,.sidebar-overlay,.tp-parent-overlay,.tp-patti,#lightbox,.img-link,img,video,canvas,input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=reset]),textarea,select,[contenteditable=true]';
 let press=null,releaseTimer=0,releaseTarget=null;
 function clearRelease(){
   clearTimeout(releaseTimer);
   if(releaseTarget)releaseTarget.classList.remove('medpyq-pressed');
   releaseTarget=null;
 }
 function end(flash=false){
   if(!press)return;
   const {el,at}=press;press=null;
   if(flash&&el.isConnected){
     clearRelease();releaseTarget=el;
     releaseTimer=setTimeout(clearRelease,Math.max(50,105-(performance.now()-at)));
   }else el.classList.remove('medpyq-pressed');
 }
 function down(e){
   if(e.pointerType==='mouse'){end();clearRelease();root.classList.remove('medpyq-touch-input');return;}
   if(e.pointerType!=='touch'&&e.pointerType!=='pen')return;
   root.classList.add('medpyq-touch-input');
   if(!e.isPrimary){end();clearRelease();return;}
   end();clearRelease();
   const target=e.target instanceof Element?e.target:null;
   if(!target||target.closest(ignored))return;
   const el=target.closest(selector);
   if(!el||el.matches(ignored)||el.closest('[aria-disabled=true]')||el.matches(':disabled,.ud-option.disabled,.ud-option.correct,.ud-option.wrong')||el.closest('.tp-fan-stage'))return;
   el.classList.add('medpyq-touch-target','medpyq-pressed');
   press={el,id:e.pointerId,x:e.clientX,y:e.clientY,at:performance.now()};
 }
 const opts={capture:true,passive:true};
 document.addEventListener('pointerdown',down,opts);
 document.addEventListener('pointermove',e=>{if(press&&e.pointerId===press.id&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>10)end();},opts);
 document.addEventListener('pointerup',e=>{if(press&&e.pointerId===press.id)end(true);},opts);
 document.addEventListener('pointercancel',()=>{end();clearRelease();},opts);
 document.addEventListener('scroll',()=>{end();clearRelease();},opts);
 document.addEventListener('visibilitychange',()=>{end();clearRelease();});
 window.addEventListener('blur',()=>{end();clearRelease();});
 window.addEventListener('pagehide',()=>{end();clearRelease();});
})();
