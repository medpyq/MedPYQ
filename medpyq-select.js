(()=>{'use strict';
const targets='#test-year-filter,#test-status-filter,#filter-attempt-status,#deck-filter-attempt-status,#kind-filter,#status-filter';
const widgets=new Map();
function refresh(){for(const [s,w] of widgets){if(!s.isConnected){widgets.delete(s);continue;}w.refresh();}}
function install(s){
 if(widgets.has(s))return;
 const segment=s.id==='kind-filter',root=document.createElement('div');root.className=segment?'mp-segment':'mp-select';s.after(root);
 const label=s.getAttribute('aria-label')||s.closest('label')?.firstChild?.textContent?.trim()||'Question progress';
 let toggle,list,signature='',previous='';
 const close=()=>{if(!segment){list.hidden=true;toggle.setAttribute('aria-expanded','false');}};
 const choose=value=>{s.value=value;s.dispatchEvent(new Event('change',{bubbles:true}));refresh();close();if(!segment)toggle.focus();};
 if(!segment){
  toggle=document.createElement('button');toggle.type='button';toggle.className='mp-select-toggle';toggle.setAttribute('aria-haspopup','listbox');toggle.setAttribute('aria-expanded','false');
  list=document.createElement('div');list.className='mp-select-list';list.id='mp-options-'+s.id;list.hidden=true;list.setAttribute('role','listbox');list.setAttribute('aria-label',label);toggle.setAttribute('aria-controls',list.id);
  root.append(toggle,list);
  toggle.onclick=()=>{refresh();if(!list.hidden){close();return;}widgets.forEach(w=>w.close());list.hidden=false;toggle.setAttribute('aria-expanded','true');(list.querySelector('[aria-selected=true]')||list.firstChild)?.focus();};
  toggle.onkeydown=e=>{if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();toggle.click();}};
  list.onkeydown=e=>{const rows=[...list.querySelectorAll('button:not(:disabled)')],i=rows.indexOf(document.activeElement);if(e.key==='Escape'){e.preventDefault();close();toggle.focus();}else if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();rows[e.key==='Home'?0:e.key==='End'?rows.length-1:(i+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length]?.focus();}else if(e.key==='Tab')close();};
 }else{root.setAttribute('role','group');root.setAttribute('aria-label',label);}
 function sync(){
  const options=[...s.options],next=JSON.stringify(options.map(o=>[o.value,o.text,o.disabled]));
  const dest=segment?root:list;
  if(signature!==next){signature=next;dest.replaceChildren();for(const o of options){const b=document.createElement('button');b.type='button';b.className='mp-select-option';b.textContent=o.text;b.dataset.value=o.value;b.disabled=o.disabled;if(!segment)b.setAttribute('role','option');b.onclick=()=>choose(o.value);dest.append(b);}}
  if(!segment){toggle.textContent=s.selectedOptions[0]?.text||label;toggle.setAttribute('aria-label',label+': '+toggle.textContent);toggle.disabled=s.disabled;}
  for(const b of dest.children)b.setAttribute(segment?'aria-pressed':'aria-selected',String(b.dataset.value===s.value));
  previous=s.value;
 }
 widgets.set(s,{refresh:sync,close,root});s.classList.add('mp-select-native');s.addEventListener('change',refresh);sync();
}
function scan(){document.querySelectorAll(targets).forEach(install);refresh();}
function init(){scan();new MutationObserver(records=>{if(records.some(r=>!r.target.closest?.('.mp-select,.mp-segment')))scan();}).observe(document.body,{subtree:true,childList:true});}
document.addEventListener('click',e=>{for(const w of widgets.values())if(!w.root.contains(e.target))w.close();});
window.refreshMedpyqSelects=refresh;
window.filterMedpyqExams=input=>{const q=input.value.trim().toLowerCase();for(const group of input.parentElement.querySelectorAll('.mp-exam-group')){let n=0;for(const row of group.querySelectorAll('label')){row.hidden=!row.textContent.toLowerCase().includes(q);if(!row.hidden)n++;}group.hidden=n===0;if(q&&n)group.open=true;}};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
