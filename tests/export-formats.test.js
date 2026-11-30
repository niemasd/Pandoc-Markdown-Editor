import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  PANDOC_EXPORT_FORMAT_GROUPS,
  PANDOC_EXPORT_FORMATS,
  getPandocExportFormat,
  createPandocExportFilename,
  createPandocExportOptions
} from '../src/core/export-formats.js';

const appSource = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');
const buildSource = await readFile(new URL('../scripts/build.mjs', import.meta.url), 'utf8');
const prepareSource = await readFile(new URL('../scripts/prepare-pandoc-wasm.mjs', import.meta.url), 'utf8');

test('export catalogue starts with the four agreed formats', () => {
  assert.deepEqual(PANDOC_EXPORT_FORMATS.slice(0, 4).map(format => format.id), ['plain', 'docx', 'html', 'rtf']);
  assert.equal(getPandocExportFormat('plain').extension, 'txt');
});

test('export catalogue includes ODT, EPUB, and optional PPTX', () => {
  for (const id of ['odt', 'epub', 'pptx']) assert.ok(getPandocExportFormat(id), `${id} should be offered`);
});

test('PDF is deliberately excluded from the Pandoc WASM export formats', () => {
  assert.equal(getPandocExportFormat('pdf'), null);
  assert.ok(!PANDOC_EXPORT_FORMATS.some(format => format.id === 'pdf'));
});

test('export filenames are sanitized and get the selected writer extension', () => {
  assert.equal(createPandocExportFilename('Research Notes.md', getPandocExportFormat('docx')), 'Research Notes.docx');
  assert.equal(createPandocExportFilename('../Quarterly: Report.docx', getPandocExportFormat('html')), '..-Quarterly- Report.html');
});

test('Pandoc export options specify Markdown input and the selected output writer', () => {
  assert.deepEqual(createPandocExportOptions(getPandocExportFormat('docx'), 'draft.docx'), {
    from: 'markdown', to: 'docx', 'output-file': 'draft.docx', standalone: true, toc: true, 'toc-depth': 6, 'number-sections': false, citeproc: true
  });
  assert.equal(createPandocExportOptions(getPandocExportFormat('plain'), 'draft.txt').standalone, false);
  assert.equal(createPandocExportOptions(getPandocExportFormat('plain'), 'draft.txt').toc, false);
  assert.equal(createPandocExportOptions(getPandocExportFormat('plain'), 'draft.txt', { numberSections: true })['number-sections'], true);
  assert.equal(createPandocExportOptions(getPandocExportFormat('html'), 'draft.html', { numberSections: true })['number-sections'], true);
  assert.equal(createPandocExportOptions(getPandocExportFormat('plain'), 'draft.txt').citeproc, true);
});

test('standalone document exports include a six-level table of contents', () => {
  for (const id of ['html', 'docx', 'rtf', 'odt', 'epub', 'pptx', 'latex', 'typst', 'docbook5', 'tei']) {
    const format = getPandocExportFormat(id);
    assert.equal(createPandocExportOptions(format, 'document.' + format.extension).toc, true, id);
    assert.equal(createPandocExportOptions(format, 'document.' + format.extension)['toc-depth'], 6, id);
  }
});

test('unsupported formats and unsafe output paths are rejected', () => {
  assert.throws(() => createPandocExportOptions({ id: 'pdf', extension: 'pdf' }, 'document.pdf'), /supported export format/i);
  assert.throws(() => createPandocExportOptions(getPandocExportFormat('docx'), '../document.docx'), /filename is invalid/i);
  assert.throws(() => createPandocExportOptions(getPandocExportFormat('docx'), 'document.txt'), /must end in/i);
});

test('File menu has Export Document and no redundant Enter Markdown command', () => {
  const fileMenu = appSource.match(/File:\s*\[([\s\S]*?)\],\s*Edit:/)?.[1] || '';
  assert.match(fileMenu, /Export Document/);
  assert.doesNotMatch(fileMenu, /Enter Markdown/);
  assert.match(appSource, /case 'export-document': openExportDialog\(\)/);
});

test('export conversion is lazy-loaded in the browser and downloads Pandoc output', () => {
  assert.match(appSource, /await import\('\.\/core\/pandoc-export\.js'\)/);
  assert.match(appSource, /const numberSections = isSectionNumberingEnabled\(active\.content\)/);
  assert.match(appSource, /createPandocExportOptions\(format, filename, \{ numberSections \}\)/);
  assert.match(appSource, /function preparePandocExportMarkdown\(markdown\)/);
  assert.match(appSource, /convertPandocMarkdown\(exportContent, options, \{\}\)/);
  assert.match(appSource, /completedExport = \{ blob: new Blob\(\[finalBlob\]/);
  assert.match(appSource, /if \(completedExport\) \{[\s\S]*?downloadBlob\(completedExport\.blob, completedExport\.filename\)/);
  assert.match(appSource, /exportButton\.textContent = 'Download file'/);
});

test('build prepares the Pandoc WASM runtime and copies it into the static output', () => {
  assert.match(buildSource, /preparePandocWasmAssets\(\)/);
  assert.match(buildSource, /cp\(pandocRuntime, path\.join\(output, 'vendor', 'pandoc'\)/);
  assert.match(prepareSource, /pandoc\.wasm/);
  assert.match(prepareSource, /browser_wasi_shim/);
});

test('Edit menu labels the metadata editor Pandoc Metadata and exposes numbering', () => {
  const editMenu = appSource.match(/Edit:\s*\[([^\n]+)\]/)?.[1] || '';
  assert.match(editMenu, /Pandoc Metadata/);
  assert.doesNotMatch(editMenu, /\['Metadata',/);
  assert.match(appSource, /id="metadata-number-sections"/);
});
