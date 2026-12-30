// Only allow inert rich-text content in question/answer rendering. Never sanitize UI templates.
const tags=new Set('P BR DIV SPAN STRONG B I EM U S DEL STRIKE SUB SUP UL OL LI TABLE THEAD TBODY TFOOT TR TH TD CAPTION COLGROUP COL H1 H2 H3 H4 H5 H6 BLOCKQUOTE PRE CODE IMG FIGURE FIGCAPTION HR A SMALL MARK DL DT DD'.split(' '));
const blocked=new Set('SCRIPT STYLE IFRAME FRAME FRAMESET OBJECT EMBED SVG MATH FORM INPUT BUTTON LINK META TEXTAREA TEMPLATE NOSCRIPT VIDEO AUDIO SOURCE BASE'.split(' '));
const htmlNS='http://www.w3.org/1999/xhtml';
export function escapeHTML(value){return String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
export function safeContentUrl(value,base=globalThis.document?.baseURI){
 if(typeof value!=='string'||!value.trim())return '';
 try{const u=new URL(value,base);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}
}
export function safeImageAttr(value){return escapeHTML(safeContentUrl(value));}
export function safeContent(raw){
 const template=document.createElement('template');template.innerHTML=String(raw??'');
 const out=document.createElement('div');
 function copy(n,parent,depth=0){
  if(depth>100)return;
  if(n.nodeType===3){parent.append(document.createTextNode(n.textContent));return;}
  if(n.nodeType!==1||n.namespaceURI!==htmlNS||blocked.has(n.tagName))return;
  let target=parent;
  if(tags.has(n.tagName)){
   const el=document.createElement(n.tagName.toLowerCase());
   if(n.tagName==='IMG'){const s=safeContentUrl(n.getAttribute('src'));if(!s)return;el.src=s;el.alt=n.getAttribute('alt')||'Medical illustration';el.loading='lazy';el.referrerPolicy='no-referrer';}
   if(n.tagName==='A'){const h=safeContentUrl(n.getAttribute('href'));if(h){el.href=h;el.target='_blank';el.rel='noopener noreferrer';}}
   for(const k of ['rowspan','colspan','start','value','span','width','height']){const v=n.getAttribute(k);if(v!=null&&/^[0-9]{1,4}$/.test(v)&&+v>0&&+v<=2000)el.setAttribute(k,v);}
   for(const k of ['text-align','font-weight','font-style','text-decoration','vertical-align','color','background-color']){let v=n.style?.getPropertyValue(k);if(v&&/^[a-zA-Z0-9#(),.% -]{1,80}$/.test(v))el.style.setProperty(k,v);}
   parent.append(el);target=el;
  }
  for(const child of n.childNodes)copy(child,target,depth+1);
 }
 for(const child of template.content.childNodes)copy(child,out);
 return out.innerHTML;
}
