import { escapeHtml } from './utils.js';

export function splitFrontmatter(markdown = '') {
  const text = String(markdown).replace(/^\uFEFF/, '');
  const match = text.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  if (!match) return { yaml: '', body: text, hasFrontmatter: false };
  return { yaml: match[1], body: text.slice(match[0].length), hasFrontmatter: true };
}

export function decodeYamlScalar(value = '') {
  const text = String(value ?? '').trim();
  if (!text) return '';
  if (text.startsWith('"') && text.endsWith('"')) {
    try { return JSON.parse(text); }
    catch { return text.slice(1, -1).replace(/\\(["\\])/g, '$1'); }
  }
  if (text.startsWith("'") && text.endsWith("'")) return text.slice(1, -1).replace(/''/g, "'");
  if (text === 'null' || text === '~') return '';
  // Keep structured YAML snippets (including block sequences and maps)
  // intact instead of treating them as scalar text.
  if (/^(?:[-?][ \t]|[\[{|>])/.test(text) || text.includes('\n')) return text;
  return text;
}

function scalar(value = '') {
  return decodeYamlScalar(value);
}

export function readCommonMetadata(yaml = '') {
  const result = { title: '', subtitle: '', author: '', date: '' };
  for (const line of String(yaml).split(/\r?\n/)) {
    const match = line.match(/^(title|subtitle|author|date)\s*:\s*(.*)$/i);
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

/** Encode a scalar field for the Pandoc Metadata form without altering YAML snippets. */
export function encodeYamlScalar(value = '') {
  const raw = String(value ?? '');
  const text = raw.trim();
  if (!text) return '';
  if (text.includes('\n') || /^(?:[-?][ \t]|[\[{|>])/.test(text)) return raw.replace(/\r\n?/g, '\n').trim();
  return yamlValue(text);
}

export function updateYamlFields(yaml = '', fields = {}) {
  const requested = new Map();
  for (const key of ['title', 'subtitle', 'author', 'date']) {
    if (Object.hasOwn(fields, key)) requested.set(key, yamlValue(fields[key]));
  }
  const output = [];
  const written = new Set();
  let skipContinuation = false;
  for (const line of String(yaml).replace(/\r\n?/g, '\n').split('\n')) {
    const rootEntry = line.match(/^([A-Za-z_][A-Za-z0-9_-]*)\s*:/);
    if (rootEntry) {
      skipContinuation = false;
      const key = rootEntry[1].toLowerCase();
      if (requested.has(key)) {
        if (!written.has(key)) {
          const value = requested.get(key);
          if (value) output.push(`${key}: ${value}`);
          written.add(key);
        }
        // Replace the entire value, not just its first line. This safely
        // converts an existing author list or block scalar to a sidebar scalar.
        skipContinuation = true;
      } else output.push(line);
      continue;
    }
    if (skipContinuation && (!line.trim() || /^\s/.test(line))) continue;
    skipContinuation = false;
    output.push(line);
  }
  for (const [key, value] of requested) {
    if (!written.has(key) && value) output.push(`${key}: ${value}`);
  }
  return output.join('\n').replace(/^\n+|\n+$/g, '');
}

export function combineFrontmatter(yaml, body) {
  const cleanYaml = String(yaml ?? '').trim();
  const cleanBody = String(body ?? '').replace(/^\n+/, '');
  return cleanYaml ? `---\n${cleanYaml}\n---\n\n${cleanBody}` : cleanBody;
}

export function metadataSummary(metadata) {
  return [metadata.title, metadata.subtitle, metadata.author, metadata.date].filter(Boolean).join(' · ');
}


/**
 * Split a YAML metadata block into root-level key/value snippets. This is not a
 * YAML parser; it is a conservative editor helper that preserves the original
 * value text (including nested arrays/maps and block scalars) for round-tripping.
 */
export function splitTopLevelYamlEntries(yaml = '') {
  const lines = String(yaml).replace(/\r\n?/g, '\n').split('\n');
  const entries = [];
  const preamble = [];
  let current = null;
  const commit = () => {
    if (!current) return;
    const continuation = current.continuation.map(line => line.replace(/^ {0,2}/, ''));
    const valueLines = current.inlineValue ? [current.inlineValue, ...continuation] : [...continuation];
    while (valueLines.length && valueLines.at(-1) === '') valueLines.pop();
    current.value = valueLines.join('\n');
    entries.push(current);
    current = null;
  };

  for (const line of lines) {
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$/);
    if (match) {
      commit();
      current = { key: match[1], inlineValue: match[2] || '', continuation: [] };
    } else if (current) {
      current.continuation.push(line);
    } else {
      preamble.push(line);
    }
  }
  commit();
  while (preamble.length && !preamble.at(-1).trim()) preamble.pop();
  return { preamble: preamble.join('\n'), entries };
}

/** Render one field's raw YAML value under its root-level key. */
export function renderTopLevelYamlEntry(key, value = '') {
  const cleanKey = String(key || '').trim();
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(cleanKey)) throw new Error(`Invalid YAML metadata key: ${cleanKey || '(empty)'}`);
  const cleanValue = String(value ?? '').replace(/\r\n?/g, '\n').replace(/\n+$/g, '');
  if (!cleanValue.trim()) return '';
  const lines = cleanValue.split('\n');
  if (lines.length === 1) return `${cleanKey}: ${lines[0]}`;
  if (/^[|>][+-]?(?:[1-9])?$/.test(lines[0])) {
    // A block-scalar body must be indented farther than its indicator.
    return `${cleanKey}:\n  ${lines[0]}\n${lines.slice(1).map(line => line ? `    ${line}` : '').join('\n')}`;
  }
  return `${cleanKey}:\n${lines.map(line => line ? `  ${line}` : '').join('\n')}`;
}

/** Update selected root-level metadata keys while preserving all other entries. */
export function updateTopLevelYamlEntries(yaml = '', updates = new Map()) {
  const { preamble, entries } = splitTopLevelYamlEntries(yaml);
  const pending = new Map(updates instanceof Map ? updates : Object.entries(updates || {}));
  const output = [];
  if (preamble.trim()) output.push(preamble);
  const written = new Set();

  for (const entry of entries) {
    if (!pending.has(entry.key)) {
      output.push(renderTopLevelYamlEntry(entry.key, entry.value));
      continue;
    }
    if (written.has(entry.key)) continue;
    written.add(entry.key);
    const rendered = renderTopLevelYamlEntry(entry.key, pending.get(entry.key));
    if (rendered) output.push(rendered);
  }
  for (const [key, value] of pending) {
    if (written.has(key)) continue;
    const rendered = renderTopLevelYamlEntry(key, value);
    if (rendered) output.push(rendered);
  }
  return output.filter(Boolean).join('\n').replace(/^\n+|\n+$/g, '');
}
