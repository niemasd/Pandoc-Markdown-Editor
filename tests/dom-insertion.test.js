import test from 'node:test';
import assert from 'node:assert/strict';
import { insertFragmentAtRange } from '../src/core/dom-insertion.js';

function makeCanvas() {
  return {
    childNodes: [],
    contains(node) {
      for (let current = node; current; current = current.parentNode) if (current === this) return true;
      return false;
    }
  };
}

function makeRange(canvas, startContainer = canvas) {
  return {
    startContainer,
    inserted: false,
    cloneRange() { return makeRange(canvas, this.startContainer); },
    selectNodeContents(node) { this.startContainer = node; },
    collapse() {},
    deleteContents() {},
    insertNode(fragment) {
      const parent = this.startContainer === canvas ? canvas : this.startContainer;
      const nodes = [...fragment.childNodes];
      fragment.childNodes.length = 0;
      for (const node of nodes) {
        node.parentNode = parent;
        (parent.childNodes ||= []).push(node);
      }
      this.inserted = true;
    },
    setStartAfter(node) { this.startContainer = node.parentNode; }
  };
}

function makeSelection() {
  return {
    range: null,
    removeAllRanges() { this.range = null; },
    addRange(range) { this.range = range; }
  };
}

test('inserts the prepared citation fragment at the saved in-document range', () => {
  const canvas = makeCanvas();
  const paragraph = { parentNode: canvas, childNodes: [] };
  canvas.childNodes.push(paragraph);
  const token = { nodeType: 1, className: 'pme-citation' };
  const fragment = { childNodes: [token] };
  const selection = makeSelection();

  const inserted = insertFragmentAtRange(
    canvas,
    makeRange(canvas, paragraph),
    fragment,
    selection,
    () => makeRange(canvas)
  );

  assert.equal(inserted, true);
  assert.equal(token.parentNode, paragraph);
  assert.equal(canvas.contains(token), true);
  assert.ok(selection.range, 'caret is restored after the citation token');
});

test('falls back to the end of the editor when the saved range is detached', () => {
  const canvas = makeCanvas();
  const token = { nodeType: 1, className: 'pme-citation' };
  const selection = makeSelection();

  const inserted = insertFragmentAtRange(
    canvas,
    makeRange({ contains: () => false }, {}),
    { childNodes: [token] },
    selection,
    () => makeRange(canvas)
  );

  assert.equal(inserted, true);
  assert.equal(canvas.contains(token), true);
  assert.equal(token.parentNode, canvas);
});

test('does not report success for an empty fragment', () => {
  const canvas = makeCanvas();
  assert.equal(insertFragmentAtRange(canvas, null, { childNodes: [] }, makeSelection(), () => makeRange(canvas)), false);
});
