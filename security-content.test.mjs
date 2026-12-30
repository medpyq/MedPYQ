import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {safeContentUrl,escapeHTML} from './safe-content.mjs';
test('URL policy rejects non-HTTPS, credentials and malformed values',()=>{
 const base='https://medpyq.com/viewer.html';
 for(const v of ['javascript:alert(1)','data:text/html,<script>','http://example.org/a','https://user:pass@example.org/a','',null])assert.equal(safeContentUrl(v,base),'');
 assert.equal(safeContentUrl('/images/a.webp',base),'https://medpyq.com/images/a.webp');
 assert.equal(escapeHTML('"\'<> &'),'&quot;&#39;&lt;&gt; &amp;');
});
test('rich-text entry points import the allowlist sanitizer',()=>{
 for(const name of ['viewer.html','test-engine.html','recall-engine.html','index.html']){
 const s=readFileSync(new URL(name,import.meta.url),'utf8');assert.match(s,/import \{safeContent,safeImageAttr,escapeHTML as safeText\}/); assert.match(s,/safeContent\(/);
 }
});
