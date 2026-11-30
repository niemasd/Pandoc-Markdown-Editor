/** Map an editable block element to the toolbar's block-style option. */
export function blockStyleValueFromTagName(tagName = '') {
  const normalized = String(tagName).toLowerCase();
  if (/^h[1-6]$/.test(normalized)) return normalized;
  if (normalized === 'blockquote' || normalized === 'pre') return normalized;
  return 'p';
}
