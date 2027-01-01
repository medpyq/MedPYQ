import {getFunctions,httpsCallable} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-functions.js';
export function createUsageReporter(app,auth){
 const callable=httpsCallable(getFunctions(app,'us-central1'),'recordUsageActivity');
 let lastSent=0,lastPage='home',timer=null;
 async function send(page='other',force=false){
  if(!auth.currentUser)return;
  lastPage=page;
  const now=Date.now();if(!force&&now-lastSent<60000)return;
  lastSent=now;
  try{await callable({page});}catch(error){console.warn('Usage heartbeat unavailable',error?.code||'unknown');}
 }
 function start(page=lastPage){
  if(timer)clearInterval(timer);
  lastPage=page;send(page,true);
  timer=setInterval(()=>{if(!document.hidden)send(lastPage);},5*60*1000);
 }
 function stop(){if(timer)clearInterval(timer);timer=null;lastSent=0;}
 return {send,start,stop};
}
