import test from 'node:test';
import assert from 'node:assert/strict';
import { getHeadingIds, ensureUniqueHeadingIds } from '../src/core/heading-ids.js';
import { markdownToHtml } from '../src/core/markdown.js';
test('heading IDs are unique for repeated and punctuation-heavy headings', () => {
  const source = '# Same Heading\n\n# Same Heading\n\n# A heading with punctuation!\n';
  assert.deepEqual([...getHeadingIds(source).values()], ['same-heading', 'same-heading-2', 'a-heading-with-punctuation']);
});
test('explicit Pandoc IDs are retained and duplicates receive suffixes', () => {
  const source = '# Custom {#chosen .wide}\n\n# Duplicate {#chosen}\n';
  assert.deepEqual([...getHeadingIds(source).values()], ['chosen', 'chosen-2']);
  assert.match(ensureUniqueHeadingIds(source), /# Custom \{#chosen \.wide\}/);
  assert.match(ensureUniqueHeadingIds(source), /# Duplicate \{#chosen-2\}/);
});
test('frontmatter and fenced code are excluded from heading IDs', () => {
  const source = '---\ntitle: "# Not a heading"\n---\n\n~~~md\n# Not a heading either\n~~~\n\n# Real heading';
  assert.deepEqual([...getHeadingIds(source).values()], ['real-heading']);
  assert.match(ensureUniqueHeadingIds(source), /# Real heading \{#real-heading\}/);
  assert.doesNotMatch(ensureUniqueHeadingIds(source), /Not a heading \{#/);
});
test('preview uses export anchors without saving generated IDs as source attributes', () => {
  const html = markdownToHtml('# Duplicate\n\n# Duplicate');
  assert.match(html, /<h1 id="duplicate">Duplicate<\/h1>/);
  assert.match(html, /<h1 id="duplicate-2">Duplicate<\/h1>/);
  assert.doesNotMatch(html, /data-pandoc-attrs/);
});

test('numbered preview follows heading hierarchy and skips unnumbered headings', () => {
  const source = '# Intro\n\n## Setup\n\n### Details\n\n## More\n\n# Appendix { .unnumbered }\n\n# Finish';
  const html = markdownToHtml(source, { numberSections: true });
  assert.match(html, /<span class="pme-section-number" contenteditable="false">1<\/span> Intro/);
  assert.match(html, /<span class="pme-section-number" contenteditable="false">1\.1<\/span> Setup/);
  assert.match(html, /<span class="pme-section-number" contenteditable="false">1\.1\.1<\/span> Details/);
  assert.match(html, /<span class="pme-section-number" contenteditable="false">1\.2<\/span> More/);
  assert.match(html, /<h1[^>]*>Appendix<\/h1>/);
  assert.match(html, /<span class="pme-section-number" contenteditable="false">2<\/span> Finish/);
  assert.equal(source, '# Intro\n\n## Setup\n\n### Details\n\n## More\n\n# Appendix { .unnumbered }\n\n# Finish');
});
test('numbered preview remains disabled unless requested', () => {
  assert.doesNotMatch(markdownToHtml('# Intro'), /pme-section-number/);
});
