import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const css = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8');
const app = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');

function cssRule(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  assert.ok(match, `Expected CSS rule for ${selector}`);
  return match[1];
}

test('citation result region cannot collapse inside the dialog flex column', () => {
  const results = cssRule('.citation-results');
  assert.match(results, /flex:\s*0\s+0\s+auto/);
  assert.match(results, /flex-direction:\s*column/);
  assert.match(app, /class="citation-results" aria-label="Citation search results"/);
});

test('citation reference list retains a visible area and independent scrolling', () => {
  const list = cssRule('.citation-reference-list');
  assert.match(list, /flex:\s*0\s+0\s+auto/);
  assert.match(list, /min-height:\s*\d+px/);
  assert.match(list, /max-height:\s*\d+px/);
  assert.match(list, /overflow:\s*auto/);
});

test('citation result rows have explicit visible flex layout', () => {
  const row = cssRule('.citation-reference-option');
  assert.match(row, /display:\s*flex/);
  assert.match(row, /flex:\s*0\s+0\s+auto/);
  assert.match(row, /color:\s*var\(--text\)/);
});
