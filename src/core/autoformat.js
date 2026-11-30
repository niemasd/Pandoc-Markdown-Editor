/**
 * Recognize Google Docs-style Markdown shortcuts as the user types in the
 * Interactive editor. Inline shortcuts work both when the closing marker is
 * completed and when the user types the traditional following space.
 */
export function matchInlineMarkdownAutoformat(textBeforeCaret = '') {
  const text = String(textBeforeCaret);
  const patterns = [
    { regex: /(^|[\s([{])(\*\*|__)(\S(?:.*?\S)?)\2[ \t]?$/, tagName: 'strong' },
    { regex: /(^|[\s([{])(~~)(\S(?:.*?\S)?)\2[ \t]?$/, tagName: 'del' },
    { regex: /(^|[\s([{])(`)([^`\n]+)\2[ \t]?$/, tagName: 'code' },
    { regex: /(^|[\s([{])([*_])(\S(?:.*?\S)?)\2[ \t]?$/, tagName: 'em' }
  ];

  for (const { regex, tagName } of patterns) {
    const match = regex.exec(text);
    if (!match) continue;
    const marker = match[2];
    const start = match.index + match[1].length;
    return {
      kind: 'inline',
      tagName,
      start,
      end: start + marker.length + match[3].length + marker.length,
      content: match[3],
      markerLength: marker.length,
      caretOffset: text.length - marker.length * 2
    };
  }
  return null;
}

/** Recognize an entire block prefix after its terminating space is typed. */
export function matchBlockMarkdownAutoformat(textBeforeCaret = '', textAfterCaret = '') {
  if (String(textAfterCaret)) return null;
  const text = String(textBeforeCaret);
  let match = text.match(/^ {0,3}(#{1,6})[ \t]$/);
  if (match) return { kind: 'heading', level: match[1].length, removeLength: text.length };

  match = text.match(/^ {0,3}([-+*])[ \t]$/);
  if (match) return { kind: 'unordered-list', removeLength: text.length };

  match = text.match(/^ {0,3}\d+[.)][ \t]$/);
  if (match) return { kind: 'ordered-list', removeLength: text.length };

  match = text.match(/^ {0,3}>[ \t]$/);
  if (match) return { kind: 'blockquote', removeLength: text.length };

  return null;
}
/** Map an editable block element to the toolbar's block-style option. */
export function blockStyleValueFromTagName(tagName = '') {
  const normalized = String(tagName).toLowerCase();
  if (/^h[1-6]$/.test(normalized)) return normalized;
  if (normalized === 'blockquote' || normalized === 'pre') return normalized;
  return 'p';
}

