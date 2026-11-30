import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readCommonMetadata,
  updateYamlFields,
  splitTopLevelYamlEntries,
  renderTopLevelYamlEntry,
  updateTopLevelYamlEntries,
  decodeYamlScalar,
  encodeYamlScalar
} from '../src/core/metadata.js';
import { PANDOC_METADATA_FIELD_GROUPS, PANDOC_METADATA_KEYS } from '../src/core/metadata-fields.js';

const originalYaml = `title: "A title"
subtitle: A subtitle
author:
  - Ada Lovelace
  - Grace Hopper
date: 2026-11-30
abstract: |
  First paragraph.

  Second paragraph.
keywords:
  - computing
  - history
markdown_editor_csl_style: apa
references:
  - id: example
    title: Example`;

test('common metadata reads title, subtitle, author, and date', () => {
  assert.deepEqual(readCommonMetadata(originalYaml), {
    title: 'A title', subtitle: 'A subtitle', author: '', date: '2026-11-30'
  });
});

test('common metadata updates subtitle without changing other fields', () => {
  const updated = updateYamlFields(originalYaml, { subtitle: 'Updated subtitle' });
  assert.match(updated, /title: "A title"/);
  assert.match(updated, /subtitle: "Updated subtitle"/);
  assert.match(updated, /  - Ada Lovelace\n  - Grace Hopper/);
  assert.match(updated, /abstract: \|/);
});

test('common metadata edits only root-level keys and can replace a list-valued author', () => {
  const updated = updateYamlFields(originalYaml, { title: 'Revised', author: 'Ada Lovelace' });
  assert.match(updated, /^title: Revised$/m);
  assert.match(updated, /^author: \"Ada Lovelace\"$/m);
  assert.doesNotMatch(updated, /  - Ada Lovelace/);
  assert.match(updated, /references:\n  - id: example\n    title: Example/);
});

test('top-level YAML splitting retains nested value snippets', () => {
  const { entries } = splitTopLevelYamlEntries(originalYaml);
  const map = new Map(entries.map(entry => [entry.key, entry.value]));
  assert.equal(map.get('title'), '"A title"');
  assert.equal(map.get('subtitle'), 'A subtitle');
  assert.equal(map.get('author'), '- Ada Lovelace\n- Grace Hopper');
  assert.equal(map.get('abstract'), '|\nFirst paragraph.\n\nSecond paragraph.');
  assert.match(map.get('references'), /- id: example\n  title: Example/);
});

test('top-level YAML updates edit known and custom fields and preserve untouched nested YAML', () => {
  const next = updateTopLevelYamlEntries(originalYaml, new Map([
    ['title', '"A revised title"'],
    ['subtitle', 'A revised subtitle'],
    ['abstract', '|\nA new abstract.'],
    ['markdown_editor_csl_style', 'chicago-author-date'],
    ['lang', 'en-GB'],
    ['custom-object', 'enabled: true\ncount: 2']
  ]));
  assert.match(next, /title: "A revised title"/);
  assert.match(next, /subtitle: A revised subtitle/);
  assert.match(next, /abstract:\n  \|\n    A new abstract\./);
  assert.match(next, /markdown_editor_csl_style: chicago-author-date/);
  assert.match(next, /references:\n  - id: example\n    title: Example/);
  assert.match(next, /custom-object:\n  enabled: true\n  count: 2/);
  assert.match(next, /lang: en-GB/);
});

test('metadata keys are validated and empty values remove entries', () => {
  assert.throws(() => renderTopLevelYamlEntry('not a key', 'value'), /Invalid YAML metadata key/);
  assert.equal(renderTopLevelYamlEntry('title', ''), '');
  const next = updateTopLevelYamlEntries('title: Old\nauthor: Ada', new Map([['title', ''], ['author', 'Ada']]));
  assert.doesNotMatch(next, /^title:/m);
  assert.match(next, /^author: Ada$/m);
});

test('block scalar YAML values indent content below the scalar indicator', () => {
  assert.equal(renderTopLevelYamlEntry('abstract', '|\nFirst paragraph.\n\nSecond paragraph.'), 'abstract:\n  |\n    First paragraph.\n\n    Second paragraph.');
});

test('metadata catalogue starts with sidebar fields in the same order', () => {
  assert.deepEqual(PANDOC_METADATA_FIELD_GROUPS[0].fields.slice(0, 4), ['title', 'subtitle', 'author', 'date']);
  assert.ok(PANDOC_METADATA_KEYS.has('documentclass'));
  assert.ok(PANDOC_METADATA_KEYS.has('abstract'));
  assert.ok(PANDOC_METADATA_KEYS.has('toc-depth'));
  assert.ok(PANDOC_METADATA_KEYS.has('identifier'));
  assert.ok(PANDOC_METADATA_KEYS.has('creator'));
  assert.ok(PANDOC_METADATA_KEYS.has('accessibilityFeatures'));
});

test('Pandoc Metadata scalar fields display decoded YAML strings without quote marks', () => {
  assert.equal(decodeYamlScalar('"My Research Title"'), 'My Research Title');
  assert.equal(decodeYamlScalar('"Subtitle with \\"quoted text\\""'), 'Subtitle with "quoted text"');
  assert.equal(decodeYamlScalar("'Jane''s Work'"), "Jane's Work");
  assert.equal(decodeYamlScalar('2026-11-30'), '2026-11-30');
});

test('Pandoc Metadata scalar fields are safely encoded again when saved', () => {
  for (const value of ['My Research Title', 'Subtitle: a study', 'Jane "J." Doe', "Jane's Work"]) {
    const encoded = encodeYamlScalar(value);
    assert.equal(decodeYamlScalar(encoded), value);
  }
  assert.equal(encodeYamlScalar(''), '');
});

test('structured author YAML remains a YAML snippet rather than being decoded as one scalar', () => {
  const authors = '- Ada Lovelace\n- Grace Hopper';
  assert.equal(decodeYamlScalar(authors), authors);
  assert.equal(encodeYamlScalar(authors), authors);
});

test('Pandoc Metadata dialog decodes and re-encodes the sidebar scalar fields', async () => {
  const { readFile } = await import('node:fs/promises');
  const appSource = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(appSource, /scalarFields\.has\(key\) \? decodeYamlScalar\(value\) : value/);
  assert.match(appSource, /scalarFields\.has\(key\) \? encodeYamlScalar\(input\.value\) : input\.value/);
});
