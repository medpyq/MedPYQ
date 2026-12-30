import {test} from 'node:test';import assert from 'node:assert/strict';
import {normalizePlainClipboard,clipboardAnswer} from './admin-answer-studio.mjs';
test('rich ChatGPT or Gemini clipboard preserves nested list and table HTML verbatim for sanitization',()=>{
 const rich='<h2>Heading</h2><ul><li>Item<ul><li>Nested</li></ul></li></ul><table><tr><th>A</th><th>B</th></tr><tr><td>One</td><td>Two</td></tr></table>';
 assert.equal(clipboardAnswer(rich,'Heading\nItem\nNested\nA B\nOne Two'),rich);
});
test('plain Unicode bullets and indented sub-bullets become Markdown lists',()=>{
 assert.equal(normalizePlainClipboard('• Main\n  ◦ Sub\n• Next'),'- Main\n  - Sub\n- Next');
});
test('rectangular tab-separated clipboard becomes a GFM table while code is unchanged',()=>{
 assert.equal(normalizePlainClipboard('A\tB\nOne\tTwo'),'\n| A | B |\n| --- | --- |\n| One | Two |\n');
 assert.equal(normalizePlainClipboard('```\nA\tB\nC\tD\n```'),'```\nA\tB\nC\tD\n```');
});
test('plain Markdown takes precedence over flat clipboard wrappers',()=>{
 global.window={marked:{parse:(s,opts)=>{assert.equal(opts.gfm,true);return s;}}};
 assert.equal(clipboardAnswer('<div>Flat content</div>','- Item\n  - Child'),'- Item\n  - Child');
 delete global.window;
});
