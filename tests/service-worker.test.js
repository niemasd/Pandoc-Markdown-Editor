import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [appSource, serviceWorker] = await Promise.all([
  readFile(new URL('../src/app.js', import.meta.url), 'utf8'),
  readFile(new URL('../public/service-worker.js', import.meta.url), 'utf8')
]);
const shell = serviceWorker.match(/const APP_SHELL = \[([\s\S]*?)\];/)?.[1] || '';

test('the service worker precaches every core module imported by the app', () => {
  const imports = [...appSource.matchAll(/(?:from\s*|import\()\s*['"](\.\/core\/[^'"]+\.js)['"]/g)]
    .map(([, path]) => `./src/${path.slice(2)}`);
  assert.ok(imports.length > 0, 'expected to discover app core imports');
  for (const path of imports) assert.ok(shell.includes(`"${path}"`), `Missing app module from offline shell: ${path}`);
});

test('the service worker does not precache removed CSL data assets', () => {
  assert.doesNotMatch(shell, /\.\/csl\//);
});
