import { escapeHtml } from './utils.js';

export function splitFrontmatter(markdown = '') {
  const text = String(markdown).replace(/^\uFEFF/, '');
  const match = text.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  if (!match) return { yaml: '', body: text, hasFrontmatter: false };
  return { yaml: match[1], body: text.slice(match[0].length), hasFrontmatter: true };
}

function scalar(value = '') {
  const text = String(value).trim();
  if (!text) return '';
  if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'"))) return text.slice(1, -1).replace(/\\"/g, '"');
  if (text === 'null' || text === '~') return '';
  if (text.startsWith('[') || text.startsWith('{') || text.startsWith('|') || text.startsWith('>')) return text;
  return text;
}

export function readCommonMetadata(yaml = '') {
  const result = { title: '', author: '', date: '' };
  for (const line of String(yaml).split(/\r?\n/)) {
    const match = line.match(/^\s*(title|author|date)\s*:\s*(.*)$/i);
    if (match) result[match[1].toLowerCase()] = scalar(match[2]);
  }
  return result;
}

function yamlValue(value) {
  const text = String(value ?? '').trim();
  if (!text) return '""';
  if (/^[\w./:@+-]+$/.test(text) && !/^(true|false|null|yes|no|on|off|~)$/i.test(text)) return text;
  return `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

export function updateYamlFields(yaml = '', fields = {}) {
  const lines = String(yaml).split(/\r?\n/);
  const seen = new Set();
  const output = lines.map(line => {
    const match = line.match(/^(\s*)(title|author|date)(\s*:\s*)(.*)$/i);
    if (!match) return line;
    const key = match[2].toLowerCase();
    if (!(key in fields)) return line;
    seen.add(key);
    return `${match[1]}${key}${match[3]}${yamlValue(fields[key])}`;
  });
  for (const key of ['title', 'author', 'date']) {
    if (key in fields && !seen.has(key) && String(fields[key] ?? '').trim()) output.push(`${key}: ${yamlValue(fields[key])}`);
  }
  return output.join('\n').replace(/^\n+|\n+$/g, '');
}

export function combineFrontmatter(yaml, body) {
  const cleanYaml = String(yaml ?? '').trim();
  const cleanBody = String(body ?? '').replace(/^\n+/, '');
  return cleanYaml ? `---\n${cleanYaml}\n---\n\n${cleanBody}` : cleanBody;
}

export function metadataSummary(metadata) {
  return [metadata.title, metadata.author, metadata.date].filter(Boolean).join(' · ');
}
