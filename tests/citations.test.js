import test from 'node:test';
import assert from 'node:assert/strict';
import { filterCitationReferences, formatReferenceSummary, parseBibTeX, buildPandocCitation } from '../src/core/citations.js';

const bibtex = `@article{doe2024,
  author = {Doe, Jane and Smith, Alex},
  title = {A Study of Citation Interfaces},
  journal = {Journal of Helpful Interfaces},
  year = {2024}
}
@book{garcia2021,
  author = {Garcia, Maria},
  title = {Writing with Sources},
  publisher = {Example Press},
  year = {2021}
}`;

const references = parseBibTeX(bibtex);

test('filters imported citations by citation key, title, and author', () => {
  assert.deepEqual(filterCitationReferences(references, 'doe2024').map(ref => ref.id), ['doe2024']);
  assert.deepEqual(filterCitationReferences(references, 'citation interfaces').map(ref => ref.id), ['doe2024']);
  assert.deepEqual(filterCitationReferences(references, 'maria').map(ref => ref.id), ['garcia2021']);
  assert.deepEqual(filterCitationReferences(references, 'unmatched').map(ref => ref.id), []);
});

test('returns all imported citations for an empty query', () => {
  assert.deepEqual(filterCitationReferences(references, '   ').map(ref => ref.id), ['doe2024', 'garcia2021']);
});

test('selected references can be converted into insertable Pandoc syntax', () => {
  assert.equal(buildPandocCitation(['doe2024']), '[@doe2024]');
  assert.equal(buildPandocCitation(['doe2024', 'garcia2021']), '[@doe2024; @garcia2021]');
  assert.ok(formatReferenceSummary(references[0]).includes('A Study of Citation Interfaces'));
});
