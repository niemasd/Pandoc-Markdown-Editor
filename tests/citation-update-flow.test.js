import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');

function citationWorkspace() {
  const start = app.indexOf("function openCitationManager(existingNode = null)");
  const end = app.indexOf('\nasync function importCitationFile()', start);
  assert.ok(start >= 0 && end > start);
  return app.slice(start, end);
}

test('citation action uses an explicit button instead of native method=dialog submission', () => {
  const workspace = citationWorkspace();
  assert.match(workspace, /<button type="button" class="primary-button" id="citation-submit">/);
  assert.doesNotMatch(workspace, /<form\b[^>]*method="dialog"/);
  assert.doesNotMatch(workspace, /<button type="submit"[^>]*id="citation-submit"/);
  assert.doesNotMatch(workspace, /addEventListener\('submit'/);
});

test('Insert Citation and Update Citation save on button click before closing the dialog', () => {
  const workspace = citationWorkspace();
  const clickHandler = workspace.match(/\$\('#citation-submit'\)\.addEventListener\('click',\s*\(\)\s*=>\s*\{([\s\S]*?)\}\);/);
  assert.ok(clickHandler, 'expected an explicit click handler for the citation action');
  const handler = clickHandler[1];
  assert.ok(handler.indexOf('saveCitationDialog(existingNode)') >= 0);
  assert.ok(handler.indexOf('saveCitationDialog(existingNode)') < handler.indexOf("dialog.close('save')"));
  assert.match(handler, /if \(!saveCitationDialog\(existingNode\)\) return;/);
  assert.match(handler, /showToast\(existingNode \? 'Citation updated\.' : 'Citation inserted\.'/);
});

test('new citations are inserted through the captured editor insertion target and synchronize cited references', () => {
  const start = app.indexOf('function saveCitationDialog(existingNode = null)');
  const end = app.indexOf('\nfunction openCitationManager(existingNode = null)', start);
  const save = app.slice(start, end);
  assert.match(save, /applyEditorInsertion\(source,[\s\S]*?syncCitations:\s*true/);
});

test('existing citations are verified as attached before their Markdown is saved', () => {
  const start = app.indexOf('function saveCitationDialog(existingNode = null)');
  const end = app.indexOf('\nfunction openCitationManager(existingNode = null)', start);
  const save = app.slice(start, end);
  assert.match(save, /if \(!canvas\.contains\(existingNode\)\)[\s\S]*?existingNode\.dataset\.citation = encodeBase64Utf8\(source\)/);
});

test('changing the citation style persists document metadata and rerenders previews', () => {
  const start = app.indexOf('function saveCitationDialog(existingNode = null)');
  const end = app.indexOf('\nfunction openCitationManager(existingNode = null)', start);
  const save = app.slice(start, end);
  assert.match(save, /const style = \$\('#citation-style'\)\?\.value/);
  assert.match(save, /setYamlScalar\(nextYaml, 'markdown_editor_csl_style', style\)/);
  assert.match(save, /renderDocument\(\{ focus: true \}\)/);
});
