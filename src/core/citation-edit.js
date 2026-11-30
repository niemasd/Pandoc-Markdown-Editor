import { buildPandocCitation } from './citations.js';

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
