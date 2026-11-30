import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { htmlToMarkdown, markdownToHtml } from '../src/core/markdown.js';

let previousNode;
before(() => {
  previousNode = globalThis.Node;
  globalThis.Node = { TEXT_NODE: 3, ELEMENT_NODE: 1 };
});
after(() => {
  if (previousNode === undefined) delete globalThis.Node;
  else globalThis.Node = previousNode;
});

function textNode(value) {
  return { nodeType: 3, nodeValue: value, textContent: value };
}

function element(tagName, childNodes) {
  return {
    nodeType: 1,
    tagName,
    dataset: {},
    classList: { contains: () => false },
    childNodes,
    children: childNodes.filter(node => node.nodeType === 1),
    textContent: childNodes.map(node => node.textContent).join(''),
    getAttribute: () => null
  };
}

test('plain Interactive text nodes serialize Markdown-looking text literally', () => {
  const source = htmlToMarkdown({ childNodes: [textNode('*Hello*')] });
  assert.equal(source, '\\*Hello\\*');
  assert.equal(markdownToHtml(source), '<p>*Hello*</p>');
});

test('Interactive paragraph text escapes inline Markdown constructs', () => {
  const backtick = String.fromCharCode(96);
  const cases = [
    ['*Hello*', '\\*Hello\\*', '<p>*Hello*</p>'],
    ['**Hello**', '\\*\\*Hello\\*\\*', '<p>**Hello**</p>'],
    ['_Hello_', '\\_Hello\\_', '<p>_Hello_</p>'],
    ['~~Hello~~', '\\~\\~Hello\\~\\~', '<p>~~Hello~~</p>'],
    [backtick + 'code' + backtick, '\\' + backtick + 'code\\' + backtick, '<p>' + backtick + 'code' + backtick + '</p>'],
    ['[link](https://example.com)', '\\[link\\](https://example.com)', '<p>[link](https://example.com)</p>'],
    ['![](image.png)', '\\!\\[\\](image.png)', '<p>![](image.png)</p>'],
    ['$x$', '\\$x\\$', '<p>$x$</p>'],
    ['@doe2024', '\\@doe2024', '<p>@doe2024</p>'],
    ['<div>literal</div>', '\\<div\\>literal\\</div\\>', '<p>&lt;div&gt;literal&lt;/div&gt;</p>']
  ];

  for (const [literal, expectedSource, expectedHtml] of cases) {
    const source = htmlToMarkdown({ childNodes: [element('P', [textNode(literal)])] });
    assert.equal(source, expectedSource, 'source for ' + literal);
    assert.equal(markdownToHtml(source), expectedHtml, 'rendering for ' + literal);
  }
});

test('Interactive paragraph text escapes Markdown block prefixes', () => {
  const cases = [
    ['# Heading', '\\# Heading'],
    ['- list item', '\\- list item'],
    ['+ list item', '\\+ list item'],
    ['1. numbered item', '1\\. numbered item'],
    ['1) numbered item', '1\\) numbered item'],
    ['> quote', '\\> quote'],
    ['---', '\\---'],
    ['::: note', '\\::: note'],
    [': definition', '\\: definition']
  ];

  for (const [literal, expectedSource] of cases) {
    const source = htmlToMarkdown({ childNodes: [element('P', [textNode(literal)])] });
    assert.equal(source, expectedSource, 'source for ' + literal);
    assert.equal(markdownToHtml(source), '<p>' + literal.replace(/>/g, '&gt;') + '</p>', 'remains literal: ' + literal);
  }
});

test('a browser-generated DIV wrapper preserves plain literal text', () => {
  const source = htmlToMarkdown({ childNodes: [element('DIV', [textNode('*Hello*')])] });
  assert.equal(source, '\\*Hello\\*');
  assert.equal(markdownToHtml(source), '<p>*Hello*</p>');
});

test('unescaped Pandoc inline math delimiters still render as math', () => {
  assert.match(markdownToHtml('\\(x+y\\)'), /class="pme-math"/);
});
