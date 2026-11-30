import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveCitationSourceForSave, citationInsertionWasSerialized } from '../src/core/citation-edit.js';

const options = { prefix: '', locator: '', suffix: '', suppressAuthor: false, authorInText: false };

test('a changed reference selection is applied automatically on Update Citation', () => {
  const result = resolveCitationSourceForSave({
    source: '[@doe2024]',
    originalSelection: ['doe2024'],
    selectedReferences: ['garcia2021'],
    buildOptions: options
  });
  assert.deepEqual(result, { source: '[@garcia2021]', regenerated: true, selectionChanged: true });
});

test('a changed selection can generate a multi-reference citation', () => {
  const result = resolveCitationSourceForSave({
    source: '[@doe2024]',
    originalSelection: ['doe2024'],
    selectedReferences: ['doe2024', 'garcia2021'],
    buildOptions: options
  });
  assert.equal(result.source, '[@doe2024; @garcia2021]');
  assert.equal(result.regenerated, true);
});

test('the manually edited Pandoc syntax takes precedence over checkboxes', () => {
  const result = resolveCitationSourceForSave({
    source: 'see [@manual2025]',
    originalSelection: ['doe2024'],
    selectedReferences: ['garcia2021'],
    sourceManuallyEdited: true,
    buildOptions: options
  });
  assert.equal(result.source, 'see [@manual2025]');
  assert.equal(result.regenerated, false);
});

test('citation detail changes are applied automatically on save', () => {
  const result = resolveCitationSourceForSave({
    source: '[@doe2024]',
    originalSelection: ['doe2024'],
    selectedReferences: ['doe2024'],
    syntaxOptionsChanged: true,
    buildOptions: { ...options, locator: 'pp. 12–15', prefix: 'see' }
  });
  assert.equal(result.source, '[see @doe2024, pp. 12–15]');
  assert.equal(result.regenerated, true);
});

test('an unchanged selection preserves the original citation syntax', () => {
  const result = resolveCitationSourceForSave({
    source: 'see [@doe2024, p. 12]',
    originalSelection: ['doe2024'],
    selectedReferences: ['doe2024'],
    buildOptions: options
  });
  assert.equal(result.source, 'see [@doe2024, p. 12]');
  assert.equal(result.regenerated, false);
});


test('a new citation generates Pandoc syntax from the selected references on insert', () => {
  const result = resolveCitationSourceForSave({
    source: '',
    originalSelection: [],
    selectedReferences: ['doe2024'],
    buildOptions: options
  });
  assert.deepEqual(result, {
    source: '[@doe2024]',
    regenerated: true,
    selectionChanged: true
  });
});


test('insertion verification requires a new occurrence of each selected citation key', () => {
  assert.equal(citationInsertionWasSerialized('Prior [@doe2024]', 'Prior [@doe2024]\n\n[@doe2024]', '[@doe2024]'), true);
  assert.equal(citationInsertionWasSerialized('Prior [@doe2024]', 'Prior [@doe2024]', '[@doe2024]'), false);
  assert.equal(citationInsertionWasSerialized('', '[@doe2024]', '[@doe2024; @smith2022]'), false);
});
