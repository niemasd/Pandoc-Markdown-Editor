import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { blockStyleValueFromTagName } from '../src/core/editor-format.js';
import { markdownToHtml } from '../src/core/markdown.js';
import { createHistory, pushHistory, undoHistory, redoHistory } from '../src/core/history.js';
import { DEFAULT_SETTINGS, mergeSettings, validateSettingsImport } from '../src/core/settings.js';

const appSource = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');

test('Interactive editor does not intercept or automatically transform Markdown typing', () => {
  assert.doesNotMatch(appSource, /beforeinput|handleVisualEditorBeforeInput|handleVisualEditorInput|Autoformat|autoformat|automaticMarkdown|pref-automatic/);
  assert.match(appSource, /document-canvas'\)\.addEventListener\('input',\s*readVisualEditor\)/);
  assert.match(appSource, /document-canvas'\)\.addEventListener\('keyup',[\s\S]*?syncBlockStyleToolbar/);
  assert.doesNotMatch(appSource, /addEventListener\('keyup',[\s\S]{0,400}Markdown delimiter/);
});

test('welcome screen and application code no longer provide a separate Markdown-entry dialog', () => {
  assert.match(appSource, /welcome-actions[\s\S]*?id=\"welcome-new\"[\s\S]*?id=\"welcome-open\"[\s\S]*?id=\"welcome-url\"/);
  assert.doesNotMatch(appSource, /welcome-paste|pasted-markdown|enterMarkdown|Enter Markdown/);
  assert.doesNotMatch(appSource, /case ['\"]paste['\"]/);
  assert.match(appSource, /\$\('#welcome-new'\)\.addEventListener\('click'/);
  assert.match(appSource, /\$\('#welcome-open'\)\.addEventListener\('click'/);
  assert.match(appSource, /\$\('#welcome-url'\)\.addEventListener\('click'/);
});

test('Source and Split views retain raw Markdown editing and synchronized rendering', () => {
  assert.match(appSource, /\$\('#source-editor'\)\.addEventListener\('input',\s*readSourceEditor\)/);
  assert.match(appSource, /function readSourceEditor\(\)[\s\S]*?updateDocumentContent\(doc, \$\('#source-editor'\)\.value/);
  assert.match(appSource, /if \(state\.mode === 'split'\) \$\('#source-editor'\)\.value = content/);
  assert.equal(markdownToHtml('# Heading\n\n*italic* and **bold**'), '<h1 id="heading">Heading</h1>\n<p><em>italic</em> and <strong>bold</strong></p>');
});

test('formatting toolbar continues to map headings, code blocks, quotes, and paragraphs', () => {
  for (let level = 1; level <= 6; level++) assert.equal(blockStyleValueFromTagName(`H${level}`), `h${level}`);
  assert.equal(blockStyleValueFromTagName('BLOCKQUOTE'), 'blockquote');
  assert.equal(blockStyleValueFromTagName('PRE'), 'pre');
  for (const tag of ['P', 'DIV', 'LI', 'TD', 'TH', 'unknown']) assert.equal(blockStyleValueFromTagName(tag), 'p');
});

test('formatting toolbar follows selection and resets to Paragraph after Enter leaves a heading', () => {
  assert.match(appSource, /function syncBlockStyleToolbar\(\{ resetIfOutside = false \} = \{\}\)/);
  assert.match(appSource, /document\.addEventListener\('selectionchange',\s*syncBlockStyleToolbar\)/);
  assert.match(appSource, /addEventListener\('keyup',[\s\S]*?syncBlockStyleToolbar\(\{ resetIfOutside: true \}\)/);
  assert.match(appSource, /if \(resetIfOutside && document\.activeElement === canvas\) select\.value = 'p'/);
  assert.match(appSource, /if \(event\.key === 'Enter'\) setTimeout\(\(\) => syncBlockStyleToolbar\(\{ resetIfOutside: true \}\), 0\)/);
});

test('removed automatic Markdown preference is absent from defaults and ignored in legacy settings', () => {
  assert.equal(Object.hasOwn(DEFAULT_SETTINGS, 'automaticMarkdown'), false);
  assert.equal(Object.hasOwn(mergeSettings({ automaticMarkdown: true }), 'automaticMarkdown'), false);
  assert.equal(Object.hasOwn(validateSettingsImport({ automaticMarkdown: false, theme: 'dark' }), 'automaticMarkdown'), false);
});

test('legacy automatic Markdown preference is accepted but unrelated unknown settings remain invalid', () => {
  assert.doesNotThrow(() => validateSettingsImport({ theme: 'light', automaticMarkdown: true }));
  assert.throws(() => validateSettingsImport({ theme: 'light', madeUpSetting: true }), /unknown or unsupported/);
});

test('Undo and redo retain ordinary document snapshots without Markdown-conversion checkpoints', () => {
  let history = createHistory('initial');
  history = pushHistory(history, 'typed Markdown: *Hello*', { coalesce: true });
  assert.equal(history.present, 'typed Markdown: *Hello*');
  assert.equal(undoHistory(history).present, 'initial');
  assert.equal(redoHistory(undoHistory(history)).present, 'typed Markdown: *Hello*');
});
