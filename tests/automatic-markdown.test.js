import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { matchBlockMarkdownAutoformat, matchInlineMarkdownAutoformat } from '../src/core/autoformat.js';
import { markdownToHtml } from '../src/core/markdown.js';

const appSource = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');

test('recognizes bold and italic after a trailing space', () => {
  assert.deepEqual(matchInlineMarkdownAutoformat('A **bold phrase** '), {
    kind: 'inline', tagName: 'strong', start: 2, end: 17, content: 'bold phrase', markerLength: 2, caretOffset: 14
  });
  assert.equal(matchInlineMarkdownAutoformat('A *italic phrase* ')?.tagName, 'em');
  assert.equal(matchInlineMarkdownAutoformat('A _italic phrase_ ')?.tagName, 'em');
});

test('recognizes strikeout and inline code', () => {
  assert.equal(matchInlineMarkdownAutoformat('A ~~removed~~ ')?.tagName, 'del');
  assert.equal(matchInlineMarkdownAutoformat('A `code` ')?.tagName, 'code');
});

test('requires a whitespace boundary and a completed inline shortcut', () => {
  assert.equal(matchInlineMarkdownAutoformat('embedded*word* '), null);
  assert.equal(matchInlineMarkdownAutoformat('*unfinished '), null);
  assert.equal(matchInlineMarkdownAutoformat('*not converted*'), null);
});

test('recognizes heading levels one through six', () => {
  for (let level = 1; level <= 6; level++) {
    const format = matchBlockMarkdownAutoformat(`${'#'.repeat(level)} `);
    assert.deepEqual(format, { kind: 'heading', level, removeLength: level + 1 });
  }
});

test('recognizes unordered, ordered, and blockquote prefixes', () => {
  assert.equal(matchBlockMarkdownAutoformat('- ')?.kind, 'unordered-list');
  assert.equal(matchBlockMarkdownAutoformat('* ')?.kind, 'unordered-list');
  assert.equal(matchBlockMarkdownAutoformat('+ ')?.kind, 'unordered-list');
  assert.equal(matchBlockMarkdownAutoformat('1. ')?.kind, 'ordered-list');
  assert.equal(matchBlockMarkdownAutoformat('2) ')?.kind, 'ordered-list');
  assert.equal(matchBlockMarkdownAutoformat('> ')?.kind, 'blockquote');
});

test('block shortcuts only convert at the end of the block', () => {
  assert.equal(matchBlockMarkdownAutoformat('# ', 'heading text'), null);
  assert.equal(matchBlockMarkdownAutoformat('text # '), null);
  assert.equal(matchBlockMarkdownAutoformat('####### '), null);
});

test('Interactive input invokes automatic Markdown conversion and preserves a literal undo checkpoint', () => {
  assert.match(appSource, /addEventListener\('input',\s*handleVisualEditorInput\)/);
  assert.match(appSource, /if \(state\.settings\.automaticMarkdown\)/);
  assert.match(appSource, /updateDocumentContent\(doc, serializeVisualContent\(doc\), \{ coalesce: true \}\)/);
  assert.match(appSource, /readVisualEditor\(\{ coalesce: false \}\)/);
});

test('Settings is followed by Help in the top-level menu', () => {
  const menu = appSource.match(/<nav class="menu-bar"[\s\S]*?<\/nav>/)?.[0] || '';
  assert.ok(menu.indexOf('data-menu="Settings"') < menu.indexOf('data-menu="Help"'));
  assert.ok(menu.indexOf('data-menu="Help"') > -1);
});

test('escaped literal Markdown punctuation remains literal when restored from Undo', () => {
  assert.equal(markdownToHtml('\\*Niema\\* '), '<p>*Niema* </p>');
  assert.equal(markdownToHtml('\\`literal\\` '), '<p>`literal` </p>');
  assert.equal(markdownToHtml('\\~\\~literal\\~\\~ '), '<p>~~literal~~ </p>');
  assert.match(markdownToHtml('[hello\\_world](https://example.com)'), /<a [^>]*>hello_world<\/a>/);
});
