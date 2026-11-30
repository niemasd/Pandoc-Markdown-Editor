import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');

test('citation submission commits before closing the dialog', () => {
  const start = app.indexOf("function openCitationManager(existingNode = null)");
  const end = app.indexOf('\nasync function importCitationFile()', start);
  assert.ok(start >= 0 && end > start);
  const workspace = app.slice(start, end);
  assert.match(workspace, /form\.addEventListener\('submit',[\s\S]*?event\.preventDefault\(\);[\s\S]*?saveCitationDialog\(existingNode\)[\s\S]*?dialog\.close\('save'\)/);
});

test('existing citations are verified as attached before their Markdown is saved', () => {
  assert.match(app, /if \(!canvas\.contains\(existingNode\)\)[\s\S]*?existingNode\.dataset\.citation = encodeBase64Utf8\(source\)/);
});

test('changing the citation style persists document metadata and rerenders previews', () => {
  const start = app.indexOf('function saveCitationDialog(existingNode = null)');
  const end = app.indexOf('\nfunction openCitationManager(existingNode = null)', start);
  const save = app.slice(start, end);
  assert.match(save, /const style = \$\('#citation-style'\)\?\.value/);
  assert.match(save, /setYamlScalar\(nextYaml, 'markdown_editor_csl_style', style\)/);
  assert.match(save, /renderDocument\(\{ focus: true \}\)/);
});
