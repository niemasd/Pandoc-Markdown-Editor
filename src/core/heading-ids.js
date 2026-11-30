function parseHeading(line) {
  const match = line.match(/^([ \t]{0,3}#{1,6}[ \t]+)(.+?)\s*#*\s*$/);
  if (!match) return null;
  let headingText = match[2];
  const attributes = headingText.match(/\s+(\{[^{}]*\})\s*$/);
  const attrs = attributes?.[1] || '';
  if (attributes) headingText = headingText.slice(0, attributes.index);
  const inner = attrs ? attrs.slice(1, -1).trim() : '';
  const explicitId = inner.match(/(?:^|\s)#([\w-]+)(?=\s|$)/)?.[1] || '';
  return { prefix: match[1], headingText, inner, explicitId };
}
function slugifyHeading(text) {
  const plain = String(text)
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\u0060([^\u0060]*)\u0060/g, '$1')
    .replace(/\[\^[^\]]+\]/g, ' ')
    .replace(/\^\[[^\]]*\]/g, ' ')
    .replace(/\\(.)/g, '$1')
    .replace(/[*_~@^]/g, ' ')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_\-\s]/gu, '')
    .trim().replace(/\s+/g, '-').replace(/-+/g, '-');
  return plain || 'section';
}
function isFrontmatterLine(lines, index) {
  if (lines[0]?.replace(/^\uFEFF/, '').trim() !== '---') return false;
  const end = lines.findIndex((line, lineIndex) => lineIndex > 0 && /^(?:---|\.\.\.)\s*$/.test(line));
  return end < 0 || index <= end;
}
export function getHeadingIds(markdown = '') {
  const lines = String(markdown).replace(/\r\n?/g, '\n').split('\n');
  const ids = new Map(), used = new Set();
  let fence = null;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (isFrontmatterLine(lines, index)) continue;
    const fenceMarker = line.match(/^ {0,3}(\u0060{3,}|~{3,})/);
    if (fence) {
      if (fenceMarker && fenceMarker[1][0] === fence.char && fenceMarker[1].length >= fence.length) fence = null;
      continue;
    }
    if (fenceMarker) { fence = { char: fenceMarker[1][0], length: fenceMarker[1].length }; continue; }
    const heading = parseHeading(line);
    if (!heading) continue;
    const base = heading.explicitId || slugifyHeading(heading.headingText);
    let id = base, suffix = 2;
    while (used.has(id.toLowerCase())) id = base + '-' + suffix++;
    used.add(id.toLowerCase());
    ids.set(index, id);
  }
  return ids;
}
export function ensureUniqueHeadingIds(markdown = '') {
  const lines = String(markdown).replace(/\r\n?/g, '\n').split('\n');
  const ids = getHeadingIds(lines.join('\n'));
  for (const [index, id] of ids) {
    const heading = parseHeading(lines[index]);
    if (!heading) continue;
    const remaining = heading.inner.replace(/(?:^|\s)#[\w-]+(?=\s|$)/, ' ').replace(/\s+/g, ' ').trim();
    const attributes = ['#' + id, remaining].filter(Boolean).join(' ');
    lines[index] = heading.prefix + heading.headingText + ' {' + attributes + '}';
  }
  return lines.join('\n');
}
