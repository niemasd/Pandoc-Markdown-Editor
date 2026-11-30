import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlToMarkdown } from '../src/core/markdown.js';

function makeMathNode(latex, delimiter = '$') {
  return {
    nodeType: 1,
    tagName: 'SPAN',
    dataset: { latex: btoa(latex), mathDelimiter: delimiter },
    classList: { contains: name => name === 'pme-math' },
    childNodes: []
  };
}

test('serializes root-level inline math after existing document content', () => {
  const previousNode = globalThis.Node;
  globalThis.Node = { TEXT_NODE: 3, ELEMENT_NODE: 1 };
  try {
    const existingParagraph = {
      nodeType: 1, tagName: 'P', dataset: {},
      classList: { contains: () => false },
      childNodes: [{ nodeType: 3, nodeValue: 'Existing text', textContent: 'Existing text' }]
    };
    const canvas = { childNodes: [existingParagraph, makeMathNode('\\frac{1}{2}')] };
    assert.equal(htmlToMarkdown(canvas), 'Existing text\n\n$\\frac{1}{2}$');
  } finally {
    if (previousNode === undefined) delete globalThis.Node;
    else globalThis.Node = previousNode;
  }
});

test('preserves nested inline math serialization in a paragraph', () => {
  const previousNode = globalThis.Node;
  globalThis.Node = { TEXT_NODE: 3, ELEMENT_NODE: 1 };
  try {
    const paragraph = {
      nodeType: 1,
      tagName: 'P',
      dataset: {},
      classList: { contains: () => false },
      childNodes: [
        { nodeType: 3, nodeValue: 'Value: ', textContent: 'Value: ' },
        makeMathNode('x+y')
      ]
    };
    assert.equal(htmlToMarkdown({ childNodes: [paragraph] }), 'Value: $x+y$');
  } finally {
    if (previousNode === undefined) delete globalThis.Node;
    else globalThis.Node = previousNode;
  }
});


test('serializes a root-level citation node to Pandoc source instead of its preview label', async () => {
  const { htmlToMarkdown: serializer } = await import('../src/core/markdown.js');
  const previousNode = globalThis.Node;
  globalThis.Node = { TEXT_NODE: 3, ELEMENT_NODE: 1 };
  try {
    const citation = {
      nodeType: 1, tagName: 'SPAN', dataset: { citation: btoa('[@doe2024]') },
      classList: { contains: name => name === 'pme-citation' },
      childNodes: [{ nodeType: 3, nodeValue: '(Doe, 2024)', textContent: '(Doe, 2024)' }]
    };
    assert.equal(serializer({ childNodes: [citation] }), '[@doe2024]');
  } finally {
    if (previousNode === undefined) delete globalThis.Node;
    else globalThis.Node = previousNode;
  }
});
