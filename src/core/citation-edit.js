import { buildPandocCitation, citationKeys } from './citations.js';

function uniqueIds(values = []) {
  return [...new Set(Array.from(values, value => String(value ?? '').trim()).filter(Boolean))];
}

function sameSelection(left = [], right = []) {
  const a = uniqueIds(left).sort();
  const b = uniqueIds(right).sort();
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

/**
 * Resolve the citation text to save. A changed checkbox selection or changed
 * citation-detail field is applied automatically unless the user explicitly
 * edited the Pandoc syntax textarea, in which case the authored syntax wins.
 */
export function resolveCitationSourceForSave({
  source = '',
  originalSelection = [],
  selectedReferences = [],
  sourceManuallyEdited = false,
  syntaxOptionsChanged = false,
  buildOptions = {}
} = {}) {
  const selected = uniqueIds(selectedReferences);
  const selectionChanged = !sameSelection(originalSelection, selected);
  const shouldRegenerate = !sourceManuallyEdited
    && (selectionChanged || syntaxOptionsChanged)
    && selected.length > 0;

  return {
    source: shouldRegenerate ? buildPandocCitation(selected, buildOptions) : String(source || '').trim(),
    regenerated: shouldRegenerate,
    selectionChanged
  };
}


/**
 * Confirm that serializing an insertion added the requested citation-key
 * occurrences, rather than merely finding keys that may already exist in the
 * document. This prevents a failed insertion from being mistaken for success
 * when the same reference was cited elsewhere already.
 */
export function citationInsertionWasSerialized(previousBody, nextBody, insertedSource) {
  const countKeys = source => {
    const counts = new Map();
    for (const key of citationKeys(source)) counts.set(key, (counts.get(key) || 0) + 1);
    return counts;
  };
  const before = countKeys(previousBody);
  const after = countKeys(nextBody);
  const expected = countKeys(insertedSource);
  if (!expected.size) return false;
  return [...expected].every(([key, count]) => (after.get(key) || 0) >= (before.get(key) || 0) + count);
}
