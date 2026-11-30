import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMathSource } from '../src/core/math.js';

test('plain LaTeX input remains unchanged apart from surrounding whitespace', () => {
  assert.equal(normalizeMathSource('  \\frac{1}{2}  '), '\\frac{1}{2}');
});

test('normalizes a single pair of inline or display delimiters', () => {
  for (const [input, expected] of [
    ['$x+y$', 'x+y'],
    ['$$\\frac{1}{2}$$', '\\frac{1}{2}'],
    ['\\(x+y\\)', 'x+y'],
    ['\\[\\sum_{i=1}^n i\\]', '\\sum_{i=1}^n i']
  ]) assert.equal(normalizeMathSource(input), expected);
});

test('leaves unmatched delimiters intact instead of stripping user content', () => {
  assert.equal(normalizeMathSource('$x + y'), '$x + y');
  assert.equal(normalizeMathSource('$$x + y$'), '$$x + y$');
});
