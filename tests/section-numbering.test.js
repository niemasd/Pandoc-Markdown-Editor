import test from 'node:test';
import assert from 'node:assert/strict';
import { SECTION_NUMBERING_METADATA_KEY, isSectionNumberingEnabled } from '../src/core/section-numbering.js';

test('section-numbering preference is read from document metadata', () => {
  assert.equal(isSectionNumberingEnabled(`---
${SECTION_NUMBERING_METADATA_KEY}: true
---
# Heading`), true);
  assert.equal(isSectionNumberingEnabled(`---
${SECTION_NUMBERING_METADATA_KEY}: "yes"
---
# Heading`), true);
});

test('missing, false, and unrelated metadata leave section numbering disabled', () => {
  assert.equal(isSectionNumberingEnabled('# Heading'), false);
  assert.equal(isSectionNumberingEnabled(`---
${SECTION_NUMBERING_METADATA_KEY}: false
---
# Heading`), false);
  assert.equal(isSectionNumberingEnabled(`---
custom: true
---
# Heading`), false);
});
