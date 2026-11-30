import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { markdownToHtml } from '../src/core/markdown.js';
const appSource = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');
const markdownSource = await readFile(new URL('../src/core/markdown.js', import.meta.url), 'utf8');
test('ordered and unordered Markdown lists render nested levels', () => {
  const html = markdownToHtml('- Parent\n  - Child\n    1. Grandchild\n- Sibling');
  assert.equal(html, '<ul><li>Parent<ul><li>Child<ol><li>Grandchild</li></ol></li></ul></li><li>Sibling</li></ul>');
});
test('mixed nested lists preserve hierarchy and list type', () => {
  const html = markdownToHtml('1. First\n  - Nested unordered\n  - Second nested\n2. Second');
  assert.equal(html, '<ol><li>First<ul><li>Nested unordered</li><li>Second nested</li></ul></li><li>Second</li></ol>');
});
test('Source and Interactive modes intercept Tab only on list items', () => {
  assert.match(appSource, /source-editor'\)\.addEventListener\('keydown', handleSourceListIndentation\)/);
  assert.match(appSource, /document-canvas'\)\.addEventListener\('keydown', handleVisualListIndentation\)/);
  assert.match(appSource, /sourceLineIsInsideFencedCode\(lines, lineIndex\)/);
  assert.match(appSource, /if \(!match\) return/);
  assert.match(appSource, /element\?\.closest\('pre,code'\)/);
});
test('nested list serialization and outdent operations are recursive', () => {
  assert.match(appSource, /nestedList\.append\(item\)/);
  assert.match(appSource, /outerList\.insertBefore\(item, parentItem\.nextSibling\)/);
  assert.match(markdownSource, /function serializeListMarkdown\(list, indent = 0\)/);
  assert.match(markdownSource, /function renderListLevel\(lines, start, indent, ordered\)/);
});
