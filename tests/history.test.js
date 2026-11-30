import test from 'node:test';
import assert from 'node:assert/strict';
import { createHistory, pushHistory, undoHistory, redoHistory } from '../src/core/history.js';

test('undo and redo restore document snapshots in order', () => {
  let history = createHistory('one');
  history = pushHistory(history, 'two');
  history = pushHistory(history, 'three');
  history = undoHistory(history);
  assert.equal(history.present, 'two');
  history = redoHistory(history);
  assert.equal(history.present, 'three');
});

test('new edits after undo form a fresh undo group and clear the redo branch', () => {
  let history = createHistory('initial');
  history = pushHistory(history, 'first edit', { coalesce: true });
  history = undoHistory(history);
  history = pushHistory(history, 'different edit', { coalesce: true });
  assert.deepEqual(history.past, ['initial']);
  assert.equal(history.present, 'different edit');
  assert.deepEqual(history.future, []);
  assert.equal(undoHistory(history).present, 'initial');
});

test('edits within a typing burst coalesce until an undo boundary', () => {
  let history = createHistory('');
  history = pushHistory(history, 'a', { coalesce: true });
  history = pushHistory(history, 'ab', { coalesce: true });
  history = pushHistory(history, 'abc', { coalesce: true });
  assert.deepEqual(history.past, ['']);
  assert.equal(undoHistory(history).present, '');
});
