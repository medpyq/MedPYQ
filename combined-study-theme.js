/* Presentation preference only; no account or study-state writes. */
(()=>{
 const key='medpyq-combined-study-theme';
 const allowed=value=>value==='classic'||value==='ishq';
 let current='ishq';
 try{const saved=localStorage.getItem(key);if(allowed(saved))current=saved;}catch{}
 function apply(value,persist=false){
   if(!allowed(value))return;
   current=value;
   document.documentElement.dataset.combinedStudyTheme=value;
   if(persist){try{localStorage.setItem(key,value);}catch{}}
   document.querySelectorAll('[data-combined-theme-choice]').forEach(select=>{select.value=value;});
 }
 apply(current);
 document.addEventListener('DOMContentLoaded',()=>{
   apply(current);
   document.querySelectorAll('[data-combined-theme-choice]').forEach(select=>{
     select.addEventListener('change',()=>apply(select.value,true));
   });
 });
 window.addEventListener('storage',event=>{if(event.key===key)apply(allowed(event.newValue)?event.newValue:'ishq');});
 window.addEventListener('pageshow',event=>{if(event.persisted){try{const saved=localStorage.getItem(key);apply(allowed(saved)?saved:'ishq');}catch{apply(current);}}});
})();
