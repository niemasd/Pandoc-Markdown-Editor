import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relativePath => readFile(path.join(root, relativePath), 'utf8');

const [manifestText, lockText, appSource, serviceWorker, buildScript] = await Promise.all([
  read('package.json'),
  read('package-lock.json'),
  read('src/app.js'),
  read('public/service-worker.js'),
  read('scripts/build.mjs')
]);
const manifest = JSON.parse(manifestText);
const lock = JSON.parse(lockText);

test('package.json is the canonical application version', () => {
  assert.match(manifest.version, /^\\d+\\.\\d+\\.\\d+$/);
  assert.equal(lock.version, manifest.version);
  assert.equal(lock.packages[''].version, manifest.version);
});

test('the app UI reads its version from the package manifest', () => {
  assert.match(appSource, /import packageJson from ['"]\\.\\.\\/package\\.json['"] with \\{ type: ['"]json['"] \\}/);
  assert.match(appSource, /const APP_VERSION = packageJson\\.version/);
  assert.doesNotMatch(appSource, /\\b1\\.4\\.\\d+\\b/);
});

test('the service-worker cache name is derived from the package manifest', () => {
  assert.match(serviceWorker, /const PACKAGE_MANIFEST = ['"]\\.\\/package\\.json['"]/);
  assert.match(serviceWorker, /pme-shell-v\\$\\{manifest\\.version\\}/);
  assert.doesNotMatch(serviceWorker, /pme-shell-v\\d+\\.\\d+\\.\\d+/);
  assert.match(serviceWorker, /["']\\.\\/package\\.json["']/);
});

test('the static build publishes the package manifest for runtime version lookup', () => {
  assert.match(buildScript, /copyFile\\(path\\.join\\(root, ['"]package\\.json['"]\\), path\\.join\\(output, ['"]package\\.json['"]\\)\\)/);
});
