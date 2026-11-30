import { encodeBase64Utf8 } from './utils.js';

const CSL_TYPES = {
  article: 'article-journal', articleinpress: 'article-journal', inproceedings: 'paper-conference', conference: 'paper-conference',
  incollection: 'chapter', inbook: 'chapter', book: 'book', booklet: 'pamphlet', manual: 'manual', mastersthesis: 'thesis',
  phdthesis: 'thesis', thesis: 'thesis', techreport: 'report', report: 'report', unpublished: 'manuscript', misc: 'document', online: 'webpage'
};

function decodeBibValue(value) {
  return String(value ?? '').replace(/\\([%&_#$])/g, '$1').replace(/\\textasciitilde\{\}/g, '~').replace(/\\textbackslash\{\}/g, '\\')
    .replace(/\\['`^"~=.uvHcdb]\{?([A-Za-z])\}?/g, (match, letter) => {
      const map = { "'a": 'á', "'e": 'é', "'i": 'í', "'o": 'ó', "'u": 'ú', "'A": 'Á', "'E": 'É', "'I": 'Í', "'O": 'Ó', "'U": 'Ú', '`a': 'à', '`e': 'è', '`i': 'ì', '`o': 'ò', '`u': 'ù', '"a': 'ä', '"e': 'ë', '"i': 'ï', '"o': 'ö', '"u': 'ü', '"A': 'Ä', '"O': 'Ö', '"U': 'Ü', '~n': 'ñ', '~N': 'Ñ', '^a': 'â', '^e': 'ê', '^i': 'î', '^o': 'ô', '^u': 'û', 'cC': 'Ç', 'cc': 'ç' };
      const key = match.slice(1, 2) + letter;
      return map[key] || letter;
    })
    .replace(/[{}]/g, '').replace(/\\LaTeX\b/g, 'LaTeX').replace(/\\TeX\b/g, 'TeX').replace(/\s+/g, ' ').trim();
}

function splitBibNames(value) {
  return String(value || '').split(/\s+and\s+/i).map(name => name.trim()).filter(Boolean).map(name => {
    if (/^(others|et\s+al\.?$)/i.test(name)) return { literal: 'others' };
    if (name.includes(',')) {
      const [family, given, suffix] = name.split(',').map(part => decodeBibValue(part));
      return { ...(family ? { family } : {}), ...(given ? { given } : {}), ...(suffix ? { suffix } : {}) };
    }
    const parts = decodeBibValue(name).split(/\s+/);
    if (parts.length === 1) return { literal: parts[0] };
    const family = parts.pop();
    return { given: parts.join(' '), family };
  });
}

function parseBibEntryFields(source) {
  const fields = {};
  let i = 0;
  const skip = () => { while (i < source.length && /[\s,]/.test(source[i])) i++; };
  const readValue = () => {
    skip();
    if (source[i] === '{') {
      i++; let depth = 1; let value = '';
      while (i < source.length && depth) {
        const ch = source[i++];
        if (ch === '\\' && i < source.length) { value += ch + source[i++]; continue; }
        if (ch === '{') depth++;
        if (ch === '}') { depth--; if (!depth) break; }
        value += ch;
      }
      if (depth) throw new Error('A BibTeX field contains an unclosed brace.');
      return value;
    }
    if (source[i] === '"') {
      i++; let value = '';
      while (i < source.length) {
        const ch = source[i++];
        if (ch === '\\' && i < source.length) { value += ch + source[i++]; continue; }
        if (ch === '"') return value;
        value += ch;
      }
      throw new Error('A BibTeX field contains an unclosed quote.');
    }
    const start = i;
    while (i < source.length && source[i] !== ',' && source[i] !== '#' && source[i] !== '\n') i++;
    return source.slice(start, i).trim();
  };
  while (i < source.length) {
    skip(); if (i >= source.length) break;
    const match = source.slice(i).match(/^([\w-]+)\s*=/);
    if (!match) { while (i < source.length && source[i] !== ',') i++; continue; }
    const name = match[1].toLowerCase(); i += match[0].length;
    let value = readValue();
    skip();
    while (source[i] === '#') { i++; value += readValue(); skip(); }
    fields[name] = decodeBibValue(value);
    if (source[i] === ',') i++;
  }
  return fields;
}

export function parseBibTeX(source) {
  const text = String(source || '');
  const entries = [];
  const pattern = /@([a-zA-Z]+)\s*([({])/g;
  let match;
  while ((match = pattern.exec(text))) {
    const type = match[1].toLowerCase();
    const open = match[2];
    const close = open === '{' ? '}' : ')';
    let i = pattern.lastIndex;
    let depth = 1;
    let quoted = false;
    let escaped = false;
    while (i < text.length && depth > 0) {
      const ch = text[i++];
      if (escaped) { escaped = false; continue; }
      if (ch === '\\') { escaped = true; continue; }
      if (ch === '"') quoted = !quoted;
      if (!quoted && ch === open) depth++;
      if (!quoted && ch === close) depth--;
    }
    if (depth !== 0) throw new Error(`The BibTeX entry beginning at character ${match.index + 1} is not closed.`);
    const body = text.slice(pattern.lastIndex, i - 1);
    pattern.lastIndex = i;
    if (['comment', 'preamble', 'string'].includes(type)) continue;
    const comma = body.indexOf(',');
    if (comma < 0) throw new Error(`The ${type} entry is missing its citation key.`);
    const id = body.slice(0, comma).trim();
    if (!id) throw new Error(`The ${type} entry has an empty citation key.`);
    const fields = parseBibEntryFields(body.slice(comma + 1));
    const item = { id, type: CSL_TYPES[type] || 'document' };
    if (fields.title) item.title = fields.title;
    if (fields.author) item.author = splitBibNames(fields.author);
    if (fields.editor) item.editor = splitBibNames(fields.editor);
    if (fields.year || fields.month) item.issued = { 'date-parts': [[...(fields.year ? [Number(fields.year) || fields.year] : []), ...(fields.month ? [Number(fields.month) || fields.month] : [])]] };
    const fieldMap = {
      journal: 'container-title', journaltitle: 'container-title', booktitle: 'container-title', publisher: 'publisher',
      address: 'publisher-place', location: 'publisher-place', volume: 'volume', number: 'issue', issue: 'issue',
      pages: 'page', doi: 'DOI', url: 'URL', isbn: 'ISBN', issn: 'ISSN', edition: 'edition', series: 'collection-title',
      chapter: 'chapter-number', abstract: 'abstract', language: 'language', institution: 'publisher', school: 'publisher',
      organization: 'publisher', note: 'note', howpublished: 'genre'
    };
    for (const [from, to] of Object.entries(fieldMap)) if (fields[from] && !item[to]) item[to] = fields[from];
    entries.push(item);
  }
  if (!entries.length && text.trim()) throw new Error('No BibTeX entries were found in this file.');
  return entries;
}

function yamlString(value) {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(String(value));
}

function yamlKey(key) {
  return /^[A-Za-z0-9_-]+$/.test(String(key)) ? String(key) : JSON.stringify(String(key));
}

function emitYamlValue(lines, value, indent, prefix) {
  const spaces = ' '.repeat(indent);
  if (Array.isArray(value)) {
    if (prefix.trim() === 'date-parts:') {
      if (!value.length) { lines.push(`${spaces}${prefix} []`); return; }
      lines.push(`${spaces}${prefix}`);
      for (const parts of value) lines.push(`${' '.repeat(indent + 2)}- [${(Array.isArray(parts) ? parts : [parts]).map(yamlString).join(', ')}]`);
      return;
    }
    if (!value.length) { lines.push(`${spaces}${prefix} []`); return; }
    lines.push(`${spaces}${prefix}`);
    for (const item of value) {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const entries = Object.entries(item);
        if (!entries.length) { lines.push(`${' '.repeat(indent + 2)}- {}`); continue; }
        const [firstKey, firstValue] = entries[0];
        emitYamlValue(lines, firstValue, indent + 2, `- ${yamlKey(firstKey)}:`);
        for (const [key, nested] of entries.slice(1)) emitYamlValue(lines, nested, indent + 4, `${yamlKey(key)}:`);
      } else emitYamlValue(lines, item, indent + 2, '-');
    }
    return;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value);
    if (!entries.length) { lines.push(`${spaces}${prefix} {}`); return; }
    lines.push(`${spaces}${prefix}`);
    for (const [key, nested] of entries) emitYamlValue(lines, nested, indent + 2, `${yamlKey(key)}:`);
    return;
  }
  lines.push(`${spaces}${prefix} ${yamlString(value)}`);
}

export function serializeCslYaml(references) {
  if (!references?.length) return '';
  const lines = [];
  emitYamlValue(lines, references, 0, 'references:');
  return lines.join('\n');
}

function parseYamlScalar(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  if (value.startsWith('"')) { try { return JSON.parse(value); } catch { return value.slice(1, -1); } }
  if (value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1).replace(/''/g, "'");
  if (/^(true|false)$/i.test(value)) return value.toLowerCase() === 'true';
  if (/^-?\d+(?:\.\d+)?$/.test(value)) return Number(value);
  return value.replace(/\s+#.*$/, '').trim();
}

export function parseCslYaml(yaml = '') {
  const lines = String(yaml).split(/\r?\n/);
  const start = lines.findIndex(line => /^references\s*:\s*(?:#.*)?$/.test(line));
  if (start < 0) return [];
  const refs = [];
  let current = null;
  let currentPerson = null;
  let role = null;
  let issued = false;
  let dateParts = false;
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    if (/^[^\s#][^:]*\s*:/.test(line)) break;
    let match;
    if ((match = line.match(/^\s*-\s+id\s*:\s*(.*)$/))) {
      current = { id: String(parseYamlScalar(match[1])) }; refs.push(current); currentPerson = null; role = null; issued = false; dateParts = false; continue;
    }
    if (!current) continue;
    const indent = line.match(/^\s*/)[0].length;
    if ((match = line.match(/^\s+([\w-]+)\s*:\s*(.*)$/))) {
      const key = match[1]; const raw = match[2];
      if (['author', 'editor', 'translator'].includes(key) && !raw) { role = key; current[key] ||= []; currentPerson = null; issued = false; continue; }
      if (key === 'issued' && !raw) { issued = true; role = null; continue; }
      if (key === 'date-parts' && !raw && issued) { dateParts = true; continue; }
      if (role && indent >= 4 && currentPerson && ['family', 'given', 'literal', 'suffix', 'dropping-particle', 'non-dropping-particle'].includes(key)) { currentPerson[key] = parseYamlScalar(raw); continue; }
      if (dateParts && /^\s*-\s*\[/.test(line)) continue;
      current[key] = parseYamlScalar(raw); role = null; currentPerson = null;
      continue;
    }
    if (role && (match = line.match(/^\s+-\s+([\w-]+)\s*:\s*(.*)$/))) {
      currentPerson = { [match[1]]: parseYamlScalar(match[2]) }; current[role].push(currentPerson); continue;
    }
    if (dateParts && (match = line.match(/^\s+-\s*\[([^\]]+)\]/))) {
      const parts = match[1].split(',').map(value => parseYamlScalar(value));
      current.issued ||= { 'date-parts': [] }; current.issued['date-parts'].push(parts); continue;
    }
    if (issued && (match = line.match(/^\s+date-parts\s*:\s*\[\[([^\]]+)\]\]/))) {
      current.issued = { 'date-parts': [match[1].split(',').map(value => parseYamlScalar(value))] }; dateParts = false;
    }
  }
  return refs.filter(ref => ref.id);
}

export function extractCslYamlBlocks(yaml = '') {
  const lines = String(yaml).split(/\r?\n/);
  const start = lines.findIndex(line => /^references\s*:\s*(?:#.*)?$/.test(line));
  const blocks = new Map();
  if (start < 0) return blocks;
  let current = [];
  const flush = () => {
    if (!current.length) return;
    const first = current[0].match(/^\s*-\s+id\s*:\s*(.*)$/);
    if (first) {
      const id = String(parseYamlScalar(first[1]));
      if (id && !blocks.has(id)) blocks.set(id, current.join('\n').replace(/\n+$/g, ''));
    }
    current = [];
  };
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() && !/^\s/.test(line) && !/^\s*#/.test(line)) break;
    if (/^\s*-\s+id\s*:/.test(line)) { flush(); current = [line]; }
    else if (current.length) current.push(line);
  }
  flush();
  return blocks;
}

export function replaceYamlTopLevelBlock(yaml = '', key, replacement = '') {
  const lines = String(yaml).split(/\r?\n/);
  const start = lines.findIndex(line => new RegExp(`^${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*:`).test(line));
  let output = lines;
  if (start >= 0) {
    let end = start + 1;
    while (end < lines.length && (!lines[end].trim() || /^\s/.test(lines[end]))) end++;
    output = [...lines.slice(0, start), ...lines.slice(end)];
  }
  const clean = output.join('\n').replace(/^\n+|\n+$/g, '');
  return [clean, replacement].filter(Boolean).join('\n');
}

export function citedReferenceIds(markdown = '') {
  // Citations inside fenced/inline code or link destinations are not active citations.
  const source = String(markdown)
    .replace(/^\s*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\s*\1\s*$/gm, '')
    .replace(/(`+)(.*?)\1/g, '')
    .replace(/!?\[([^\]]*)\]\((?:<[^>]*>|[^)]*)\)/g, '$1')
    .replace(/(?<!@\{)https?:\/\/[^\s)\]]+/gi, '');
  const ids = new Set();
  const pattern = /(?<![\w\\/@])-?@(?:\{([^}]+)\}|([\w:.#$%&+?<>~\/-]+))/g;
  let match;
  while ((match = pattern.exec(source))) {
    const id = match[1] ? match[1] : (match[2] || '').replace(/[.:#$%&+?<>~\/-]+$/, '');
    if (id) ids.add(id);
  }
  return ids;
}

export function citationKeys(source = '') {
  const keys = [];
  const pattern = /-?@(?:\{([^}]+)\}|([\w:.#$%&+?<>/~\-]+))/g;
  let match;
  while ((match = pattern.exec(source))) keys.push(match[1] ? match[1] : (match[2] || '').replace(/[.:#$%&+?<>~\/-]+$/, ''));
  return keys;
}

export function buildPandocCitation(ids, { prefix = '', locator = '', suffix = '', suppressAuthor = false, authorInText = false } = {}) {
  const keys = [...new Set((ids || []).map(id => String(id).trim()).filter(Boolean))];
  if (!keys.length) throw new Error('Select at least one reference.');
  const keySyntax = id => /^[A-Za-z0-9_]+$/.test(id) ? id : `{${id}}`;
  if (authorInText && keys.length === 1 && !suppressAuthor) {
    return `${prefix ? `${prefix.trim()} ` : ''}@${keySyntax(keys[0])}${locator ? ` [${locator.trim()}]` : ''}${suffix ? ` ${suffix.trim()}` : ''}`;
  }
  const items = keys.map(id => `${suppressAuthor ? '-' : ''}@${keySyntax(id)}${locator ? `, ${locator.trim()}` : ''}`);
  if (suffix) items[items.length - 1] += locator ? ` ${suffix.trim()}` : `{}, ${suffix.trim()}`;
  return `[${prefix ? `${prefix.trim()} ` : ''}${items.join('; ')}]`;
}

export function citationPreview(ref, style = 'apa', index = 1) {
  if (!ref) return 'Missing reference';
  const names = (ref.author || ref.editor || []).map(person => person.literal || person.family || person.given || '').filter(Boolean);
  const author = names.length > 2 ? `${names[0]} et al.` : names.join(' & ') || ref.title || ref.id;
  const year = ref.issued?.['date-parts']?.[0]?.[0] || ref.year || 'n.d.';
  if (/vancouver|ieee|nature|numeric/i.test(style)) return `[${index}]`;
  if (/mla/i.test(style)) return `(${names[0] || ref.title || ref.id}${year !== 'n.d.' ? ` ${year}` : ''})`;
  return `(${author}, ${year})`;
}

export function formatReferenceSummary(ref) {
  const author = (ref.author || ref.editor || []).map(person => person.literal || [person.family, person.given].filter(Boolean).join(', ')).join('; ');
  const year = ref.issued?.['date-parts']?.[0]?.[0] || 'n.d.';
  return [author, `(${year})`, ref.title].filter(Boolean).join(' ');
}

export function filterCitationReferences(references, query = '') {
  const term = String(query || '').trim().toLocaleLowerCase();
  const items = Array.from(references || []);
  if (!term) return items;
  return items.filter(ref => [ref.id, ref.title, formatReferenceSummary(ref)]
    .filter(Boolean).join(' ').toLocaleLowerCase().includes(term));
}

export function makeCitationHtml(source) {
  return `<span class="pme-citation" contenteditable="false" data-citation="${encodeBase64Utf8(source)}" title="Edit citation">${source.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</span>`;
}
