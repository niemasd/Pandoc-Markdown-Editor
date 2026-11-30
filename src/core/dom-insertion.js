/**
 * Insert a prepared DocumentFragment at a saved editor range without relying on
 * the deprecated document.execCommand('insertHTML') command. This operation is
 * synchronous so the caller can serialize and commit the updated document in
 * the same save transaction.
 */
export function insertFragmentAtRange(canvas, savedRange, fragment, selection, createRange) {
  const nodes = [...(fragment?.childNodes || [])];
  if (!canvas || !fragment || !nodes.length || typeof createRange !== 'function') return false;

  let range = savedRange?.cloneRange?.() || null;
  if (!range || !canvas.contains(range.startContainer)) {
    range = createRange();
    range.selectNodeContents(canvas);
    range.collapse(false);
  }

  try {
    range.deleteContents();
    range.insertNode(fragment);
  } catch {
    // If a saved range became invalid while the dialog was open, retry at the
    // end of the canvas. Never report success merely because the style YAML was
    // written; at least one inserted node must be attached to the editor.
    try {
      const fallback = createRange();
      fallback.selectNodeContents(canvas);
      fallback.collapse(false);
      fallback.insertNode(fragment);
      range = fallback;
    } catch {
      return false;
    }
  }

  if (!nodes.every(node => canvas.contains(node))) return false;

  // Restore a useful caret after the inserted token. Failure to reposition the
  // caret must not undo a successful insertion.
  try {
    const caret = createRange();
    caret.setStartAfter(nodes[nodes.length - 1]);
    caret.collapse(true);
    selection?.removeAllRanges?.();
    selection?.addRange?.(caret);
  } catch {
    // The nodes are already committed to the editor; caret placement is best effort.
  }
  return true;
}
