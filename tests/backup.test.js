import test from 'node:test';
import assert from 'node:assert/strict';
import packageJson from '../package.json' with { type: 'json' };
import { buildBackup, validateBackup } from '../src/core/backup.js';

test('recovery backups identify the current application version', () => {
  const session = { documents: [], activeId: null };
  const backup = buildBackup(session, '2026-11-30T12:00:00.000Z');
  assert.equal(backup.applicationVersion, packageJson.version);
  assert.equal(validateBackup(backup), session);
});
