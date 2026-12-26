
/* MedPYQ brand gateway — only executed after existing Admin/Plus access check. */
const key='medpyq-study-gateway';
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let busy=false;
function installStyle(){
 if(document.getElementById('medpyq-gateway-style'))return;
 const css=document.createElement('style');css.id='medpyq-gateway-style';
 css.textContent=`
  #medpyq-gateway{--mg-navy:#0f2b52;--mg-gold:#eebb4d;position:fixed;inset:0;z-index:2147483647;overflow:hidden;isolation:isolate;pointer-events:auto;touch-action:none;background:transparent;font-family:Inter,Roboto,system-ui,sans-serif}
 #medpyq-gateway .mg-veil{position:absolute;inset:0;background:var(--mg-navy);animation:mg-veil 480ms ease both}
 #medpyq-gateway .mg-disc{position:absolute;left:50%;top:50%;width:min(70vw,48vh,330px);aspect-ratio:1;display:grid;place-items:center;border-radius:50%;transform:translate(-50%,-50%);background:var(--mg-navy);border:1px solid var(--mg-gold);box-shadow:0 0 0 5px #eebb4d14,0 14px 45px #07162a70,inset 0 0 35px #07162a88;animation:mg-arrive 900ms cubic-bezier(.2,.7,.2,1) both}
 #medpyq-gateway .mg-disc:before{content:'';position:absolute;inset:8%;border-radius:50%;border:1px solid #eebb4d35;pointer-events:none}
 #medpyq-gateway.mg-expand .mg-disc:before{animation:mg-brand-out 410ms ease both}
 #medpyq-gateway .mg-ring{position:absolute;inset:-7%;border:1px solid #eebb4d40;border-radius:50%;border-top:1.5px solid var(--mg-gold);border-bottom:1.5px solid var(--mg-gold);animation:mg-spin 1150ms cubic-bezier(.2,.7,.2,1) both}
 #medpyq-gateway .mg-ring:before,#medpyq-gateway .mg-ring:after{content:'';position:absolute;width:5px;height:5px;border-radius:50%;background:var(--mg-gold);top:50%;transform:translateY(-50%)}
 #medpyq-gateway .mg-ring:before{left:-2.5px}#medpyq-gateway .mg-ring:after{right:-2.5px}
 #medpyq-gateway .mg-brand{font-weight:750;color:#fff;font-size:clamp(23px,7vw,44px);letter-spacing:-.025em;line-height:1;position:relative}
 #medpyq-gateway  .mg-brand span{color:var(--mg-gold)}
 #medpyq-gateway .mg-brand:after{content:'';position:absolute;left:18%;right:18%;bottom:-15px;height:1px;background:linear-gradient(90deg,transparent,var(--mg-gold),transparent)}
 #medpyq-gateway.mg-expand .mg-disc{animation:mg-expand 760ms cubic-bezier(.45,0,.3,1) both}
 #medpyq-gateway.mg-expand :is(.mg-ring,.mg-brand){animation:mg-brand-out 410ms ease both}
 #medpyq-gateway .mg-leaf{position:absolute;top:0;bottom:0;width:50%;overflow:hidden;background:var(--mg-navy);will-change:transform;backface-visibility:hidden}
 #medpyq-gateway .mg-left{left:0;transform-origin:left center}
 #medpyq-gateway .mg-right{right:0;transform-origin:right center}
 #medpyq-gateway .mg-leaf:before{content:'';position:absolute;top:50%;width:170vmax;aspect-ratio:1;transform:translate(-50%,-50%);background:var(--mg-navy)}
 #medpyq-gateway .mg-left:before{left:100%}
 #medpyq-gateway .mg-right:before{left:0}
 #medpyq-gateway .mg-left:after,#medpyq-gateway .mg-right:after{content:'';position:absolute;top:0;bottom:0;width:1px;background:#eebb4d99;box-shadow:0 0 10px #eebb4d28}
 #medpyq-gateway .mg-left:after{right:0}#medpyq-gateway .mg-right:after{left:0}
 #medpyq-gateway.mg-open{perspective:1100px;animation:mg-release 850ms ease both}
 #medpyq-gateway.mg-open .mg-left{animation:mg-left-open 850ms cubic-bezier(.52,.08,.2,1) both}
 #medpyq-gateway.mg-open .mg-right{animation:mg-right-open 850ms cubic-bezier(.52,.08,.2,1) both}
 @keyframes mg-veil{from{opacity:0}to{opacity:1}}
 @keyframes mg-arrive{0%{opacity:0;transform:translate(calc(-50% + var(--mg-x,0px)),calc(-50% + var(--mg-y,0px))) rotate(-135deg) scale(.1)}100%{opacity:1;transform:translate(-50%,-50%) rotate(0) scale(1)}}
 @keyframes mg-spin{from{transform:rotate(-220deg);opacity:.2}to{transform:rotate(0);opacity:1}}
 @keyframes mg-brand-out{to{opacity:0;scale:1.12}}
 @keyframes mg-expand{from{width:min(70vw,48vh,330px);transform:translate(-50%,-50%)}to{width:170vmax;transform:translate(-50%,-50%);box-shadow:none;border-color:transparent}}
 @keyframes mg-left-open{to{transform:translateX(-105%) rotateY(65deg)}}
 @keyframes mg-right-open{to{transform:translateX(105%) rotateY(-65deg)}}
 @keyframes mg-release{0%,80%{opacity:1}100%{opacity:0}}
 `;document.head.append(css);
}
function overlay(){
 const el=document.createElement('div');el.id='medpyq-gateway';el.setAttribute('aria-hidden','true');document.body.append(el);return el;
}
export async function enter(isStillAuthorized){
 if(busy)return;busy=true;
 if(reduced()){if(isStillAuthorized())location.href='combined-study.html';busy=false;return;}
 if(!isStillAuthorized()){busy=false;return;}
 installStyle();
 const icon=document.querySelector('[onclick="window.profileWorldTap()"]'),box=icon?.getBoundingClientRect(),el=overlay();
 if(box){el.style.setProperty('--mg-x',box.left+box.width/2-innerWidth/2+'px');el.style.setProperty('--mg-y',box.top+box.height/2-innerHeight/2+'px');}
 el.innerHTML='<div class="mg-veil"></div><div class="mg-disc"><div class="mg-ring"></div><div class="mg-brand">Med<span>PYQ</span></div></div>';
 await pause(1050);el.classList.add('mg-expand');await pause(790);
 if(!isStillAuthorized()){el.remove();busy=false;return;}
 try{sessionStorage.setItem(key,String(Date.now()));}catch{}
 location.href='combined-study.html';
 setTimeout(()=>{if(document.contains(el)){el.remove();busy=false;}},6000);
 window.addEventListener('pageshow',e=>{if(e.persisted){el.remove();busy=false;}},{once:true});
}
export async function reveal(cover){
 if(reduced()||!cover?.isConnected){cover?.remove();return;}
 installStyle();
 const el=overlay();el.innerHTML='<div class="mg-leaf mg-left"></div><div class="mg-leaf mg-right"></div>';cover.remove();
 await pause(70);el.classList.add('mg-open');await pause(920);el.remove();
}
