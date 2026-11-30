import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { matchBlockMarkdownAutoformat, matchInlineMarkdownAutoformat, blockStyleValueFromTagName } from '../src/core/autoformat.js';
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

test('recognizes a closing marker with or without a following space', () => {
  assert.equal(matchInlineMarkdownAutoformat('embedded*word* '), null);
  assert.equal(matchInlineMarkdownAutoformat('*unfinished '), null);
  assert.equal(matchInlineMarkdownAutoformat('*Hello*')?.tagName, 'em');
  assert.equal(matchInlineMarkdownAutoformat('A **Hello**')?.tagName, 'strong');
  assert.equal(matchInlineMarkdownAutoformat('A ~~removed~~')?.tagName, 'del');
  assert.equal(matchInlineMarkdownAutoformat('A `code`')?.tagName, 'code');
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

test('Interactive typing does not intercept beforeinput to convert Markdown', () => {
  assert.doesNotMatch(appSource, /addEventListener\('beforeinput',\s*handleVisualEditorBeforeInput\)/);
  assert.doesNotMatch(appSource, /function handleVisualEditorBeforeInput\(event\)/);
});

test('Interactive input does not run automatic Markdown conversion or create conversion checkpoints', () => {
  assert.doesNotMatch(appSource, /addEventListener\('input',\s*handleVisualEditorInput\)/);
  assert.doesNotMatch(appSource, /state\.settings\.automaticMarkdown/);
  assert.doesNotMatch(appSource, /readVisualEditor\(\{ coalesce: false \}\)/);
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


test('Interactive typing does not rebuild the canvas from Markdown or synthesize caret restoration', () => {
  assert.doesNotMatch(appSource, /function renderInteractiveCanvasFromMarkdown/);
  assert.doesNotMatch(appSource, /canvas\.innerHTML = markdownToHtml\(doc\.content\)/);
  assert.doesNotMatch(appSource, /setCaretAtTextOffset\(canvas/);
});

test('Interactive keyup does not retry automatic Markdown conversion', () => {
  assert.doesNotMatch(appSource, /handleVisualEditorInput\(\{ autoformatOnly: true \}\)/);
  assert.doesNotMatch(appSource, /if \(autoformatOnly\) return false/);
});

test('block prefixes are not queued for deferred automatic Markdown conversion', () => {
  assert.doesNotMatch(appSource, /state\.pendingBlockAutoformat/);
  assert.doesNotMatch(appSource, /applyBlockMarkdownAutoformat/);
});

test('sidebar metadata fields and accordion controls are present', () => {
  assert.match(appSource, /id="meta-subtitle"/);
  assert.match(appSource, /data-sidebar-toggle="metadata"/);
  assert.match(appSource, /data-sidebar-toggle="outline"/);
  assert.match(appSource, /function toggleSidebarSection/);
});

test('Edit menu exposes the Pandoc Metadata dialog', () => {
  assert.match(appSource, /Edit: \[\['Undo', 'undo'\], \['Redo', 'redo'\], \['divider'\], \['Metadata', 'metadata'\]/);
  assert.match(appSource, /function openMetadataEditor/);
  assert.match(appSource, /updateTopLevelYamlEntries\(yaml, updates\)/);
});

test('block-style mapping reflects headings, code blocks, quotes, and paragraphs', () => {
  for (let level = 1; level <= 6; level++) {
    assert.equal(blockStyleValueFromTagName(`H${level}`), `h${level}`);
  }
  assert.equal(blockStyleValueFromTagName('BLOCKQUOTE'), 'blockquote');
  assert.equal(blockStyleValueFromTagName('PRE'), 'pre');
  for (const tag of ['P', 'DIV', 'LI', 'TD', 'TH', 'unknown']) {
    assert.equal(blockStyleValueFromTagName(tag), 'p');
  }
});

test('formatting toolbar follows the live editor selection and supports all heading levels', () => {
  assert.match(appSource, /function syncBlockStyleToolbar\(\{ resetIfOutside = false \} = \{\}\)/);
  assert.match(appSource, /document\.addEventListener\('selectionchange',\s*syncBlockStyleToolbar\)/);
  assert.match(appSource, /addEventListener\('keyup',[\s\S]*?syncBlockStyleToolbar\(\{ resetIfOutside: true \}\)/);
  assert.match(appSource, /function readVisualEditor\([\s\S]*?syncBlockStyleToolbar\(\{ resetIfOutside: true \}\)/);
  assert.match(appSource, /<option value="h5">Heading 5<\/option><option value="h6">Heading 6<\/option>/);
});

test('pressing Enter after a heading resets the toolbar to Paragraph', () => {
  assert.match(appSource, /if \(resetIfOutside && document\.activeElement === canvas\) select\.value = 'p'/);
  assert.match(appSource, /if \(event\.key === 'Enter'\) setTimeout\(\(\) => syncBlockStyleToolbar\(\{ resetIfOutside: true \}\), 0\)/);
});

