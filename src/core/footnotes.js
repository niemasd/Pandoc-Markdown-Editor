export function extractFootnoteDefinitions(markdown = '') {
  const lines = String(markdown).replace(/\r\n?/g, '\n').split('\n');
  const definitions = new Map();
  const keep = [];
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const fenceMatch = lines[i].match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      if (!fence) fence = fenceMatch[1];
      else if (fenceMatch[1][0] === fence[0] && fenceMatch[1].length >= fence.length) fence = null;
      keep.push(lines[i]); continue;
    }
    if (fence) { keep.push(lines[i]); continue; }
    const match = lines[i].match(/^\[\^([^\]]+)\]:[ \t]*(.*)$/);
    if (!match) { keep.push(lines[i]); continue; }
    const id = match[1];
    const content = [match[2]];
    while (i + 1 < lines.length) {
      const next = lines[i + 1];
      if (/^ {2,}\S/.test(next)) { content.push(next.replace(/^ {2,}/, '')); i++; continue; }
      if (!next.trim() && i + 2 < lines.length && /^ {2,}\S/.test(lines[i + 2])) { content.push(''); i++; continue; }
      break;
    }
    definitions.set(id, content.join('\n').replace(/\n+$/g, ''));
  }
  return { body: keep.join('\n'), definitions };
}

export function upsertFootnoteDefinition(markdown = '', id, content = '') {
  const { body, definitions } = extractFootnoteDefinitions(markdown);
  if (content === null) definitions.delete(id);
  else definitions.set(id, String(content));
  const notes = [...definitions.entries()].map(([key, value]) => {
    const parts = String(value).split('\n');
    return `[^${key}]: ${parts[0] || ''}${parts.slice(1).map(line => `\n    ${line}`).join('')}`;
  });
  return [body.replace(/\n+$/g, ''), ...notes].filter(part => part !== '').join('\n\n');
}

export function nextFootnoteId(markdown = '') {
  const used = new Set([...String(markdown).matchAll(/\[\^([\w-]+)\]/g)].map(match => match[1]));
  let n = 1;
  while (used.has(String(n))) n++;
  return String(n);
}
