import { escapeHtml, encodeBase64Utf8, decodeBase64Utf8, safeUrl } from './utils.js';
import { splitFrontmatter } from './metadata.js';
import { extractFootnoteDefinitions } from './footnotes.js';
import { mathNodeHtml, mathBlockToHtml } from './math.js';
import { makeCitationHtml } from './citations.js';

const rawInline = value => `<span class="pme-raw-inline" contenteditable="false" data-raw="${encodeBase64Utf8(value)}">${escapeHtml(value)}</span>`;
const rawBlock = value => `<div class="pme-raw-block" contenteditable="false" data-raw="${encodeBase64Utf8(value)}"><span class="raw-label">Preserved Pandoc source</span><code>${escapeHtml(value)}</code></div>`;

// Escape Markdown punctuation in plain Interactive-editor text. Structural
// formatting is serialized from its DOM elements, so punctuation in text
// nodes must not be reinterpreted as Markdown when the source is rendered.
const ESCAPABLE_MARKDOWN_PUNCTUATION = new Set([
  '\\', String.fromCharCode(96), '*', '_', '~', '!', '

function inlineToHtml(input) {
  let text = String(input);
  const tokens = [];
  const stash = html => {
    const key = `\u0000PME${tokens.length}\u0000`;
    tokens.push(html);
    return key;
  };
  text = text.replace(/(?<!\\)!\[([^\]]*)\]\(([^\s)]+)(?:\s+"([^"]*)")?\)/g, (_, alt, url, title) => stash(`<img src="${escapeHtml(safeUrl(url))}" alt="${escapeHtml(alt)}" ${title ? `title="${escapeHtml(title)}"` : ''}>`));
  text = text.replace(/(?<!\\)\[([^\]]+)\]\(([^\s)]+)(?:\s+"([^"]*)")?\)/g, (_, label, url, title) => stash(`<a href="${escapeHtml(safeUrl(url))}" target="_blank" rel="noopener noreferrer" ${title ? `title="${escapeHtml(title)}"` : ''}>${inlineToHtml(label)}</a>`));
  // Protect escaped punctuation before interpreting formatting, math, footnotes, citations, or raw HTML.
  text = text.replace(/\\(.)/g, (match, character) =>
    ESCAPABLE_MARKDOWN_PUNCTUATION.has(character) ? stash(escapeHtml(character)) : match
  );
  text = text.replace(/`([^`\n]+)`/g, (_, code) => stash(`<code>${escapeHtml(code)}</code>`));
  text = text.replace(/\\\(([^\n]+?)\\\)/g, (_, math) => stash(mathNodeHtml(math, false, '\\(')));
  text = text.replace(/\$([^$\n]+)\$/g, (_, math) => stash(mathNodeHtml(math, false, '$')));
  text = text.replace(/\^\[([^\]]+)\]/g, (_, note) => stash(`<span class="pme-footnote-inline" contenteditable="false" data-note="${encodeBase64Utf8(note)}" title="Edit inline footnote">${escapeHtml(note)}</span>`));
  text = text.replace(/\[\^([^\]]+)\]/g, (_, id) => stash(`<sup class="pme-footnote-ref" contenteditable="false" data-footnote-ref="${escapeHtml(id)}">${escapeHtml(id)}</sup>`));
  text = text.replace(/\[[^\]\n]*@[^\]\n]+\]/g, value => stash(makeCitationHtml(value)));
  text = text.replace(/(?<![\w\\])@(?:\{([^}]+)\}|([A-Za-z0-9_:.#$%&+?<>~/\-]+))/g, (value) => stash(makeCitationHtml(value)));
  text = text.replace(/\\[A-Za-z]+\b/g, value => stash(rawInline(value)));
  text = escapeHtml(text);
  text = text.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
  text = text.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  text = text.replace(/_([^_\n]+)_/g, '<em>$1</em>');
  text = text.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
  text = text.replace(/\u0000PME(\d+)\u0000/g, (_, index) => tokens[Number(index)] ?? '');
  return text;
}

function getAttrTail(line) {
  const match = line.match(/\s+(\{[^{}]*\})\s*$/);
  if (!match) return { text: line, attrs: '' };
  return { text: line.slice(0, match.index), attrs: match[1] };
}

function attrsToHtml(attrs) {
  if (!attrs) return '';
  const id = attrs.match(/#([\w-]+)/)?.[1];
  const classes = [...attrs.matchAll(/\.([\w-]+)/g)].map(item => item[1]);
  return `${id ? ` id="${escapeHtml(id)}"` : ''}${classes.length ? ` class="${escapeHtml(classes.join(' '))}"` : ''} data-pandoc-attrs="${encodeBase64Utf8(attrs)}"`;
}

export function markdownToHtml(markdown = '') {
  const { body: rawBody } = splitFrontmatter(markdown);
  const { body, definitions } = extractFootnoteDefinitions(rawBody);
  const lines = body.replace(/\r\n?/g, '\n').split('\n');
  const output = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }

    const fence = line.match(/^\s*(```+|~~~+)(.*)$/);
    if (fence) {
      const marker = fence[1];
      const fenceInfo = (fence[2] || '').trim();
      const language = fenceInfo.match(/^\{?\.?([A-Za-z0-9_+#.-]+)/)?.[1] || '';
      const block = [line]; i++;
      while (i < lines.length && !new RegExp(`^\\s*${marker[0]}{${marker.length},}\\s*$`).test(lines[i])) block.push(lines[i++]);
      if (i < lines.length) block.push(lines[i++]);
      const code = block.slice(1, -1).join('\n');
      output.push(`<pre data-language="${escapeHtml(language)}" data-fence-info="${encodeBase64Utf8(fenceInfo)}" data-fence-marker="${encodeBase64Utf8(marker)}"><code>${escapeHtml(code)}</code></pre>`);
      continue;
    }

    const singleLineMath = line.match(/^\s*(\$\$)(.+?)\$\$\s*$/) || line.match(/^\s*(\\\[)(.+?)\\\]\s*$/);
    if (singleLineMath) {
      output.push(mathBlockToHtml(singleLineMath[2].trim(), singleLineMath[1]));
      i++; continue;
    }

    if (/^\s*(\$\$|\\\[)\s*$/.test(line)) {
      const opener = line.trim(); const closer = opener === '$$' ? '$$' : '\\]';
      const block = []; i++;
      while (i < lines.length && lines[i].trim() !== closer) block.push(lines[i++]);
      if (i < lines.length) i++;
      output.push(mathBlockToHtml(block.join('\n').trim(), opener));
      continue;
    }

    if (/^\s*(:::+|~~~)\s*/.test(line) || /^\s*\[\^[^\]]+\]:/.test(line) || /^\s*<\/?[A-Za-z][\w:-]*(?:\s|>|\/)/.test(line) || /^\s*\\begin\{/.test(line)) {
      const block = [line];
      const divStart = /^\s*:::+/.test(line);
      const divMarker = line.match(/^\s*(:::+)/)?.[1];
      i++;
      if (divStart) {
        let depth = 1;
        while (i < lines.length && depth > 0) {
          if (new RegExp(`^\\s*${divMarker}`).test(lines[i])) depth++;
          if (new RegExp(`^\\s*${divMarker}\\s*$`).test(lines[i])) depth--;
          block.push(lines[i++]);
        }
      } else if (/^\s*\[\^[^\]]+\]:/.test(line)) {
        while (i < lines.length && /^\s{2,}/.test(lines[i])) block.push(lines[i++]);
      } else {
        while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|~~~)/.test(lines[i])) block.push(lines[i++]);
      }
      output.push(rawBlock(block.join('\n')));
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      const { text, attrs } = getAttrTail(heading[2]);
      const level = heading[1].length;
      output.push(`<h${level}${attrsToHtml(attrs)}>${inlineToHtml(text)}</h${level}>`);
      i++; continue;
    }

    if (/^\s*(---+|\*\*\*+|___+)\s*$/.test(line)) { output.push('<hr>'); i++; continue; }

    if (/^\s*>/.test(line)) {
      const quote = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) quote.push(lines[i++].replace(/^\s*> ?/, ''));
      output.push(`<blockquote>${markdownToHtml(quote.join('\n')).replace(/^<div[^>]*>|<\/div>$/g, '')}</blockquote>`);
      continue;
    }

    if (/^\s*[-+*]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const items = [];
      while (i < lines.length && (ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-+*]\s+/).test(lines[i])) {
        items.push(lines[i].replace(/^\s*(?:[-+*]|\d+[.)])\s+/, ''));
        i++;
      }
      output.push(`<${ordered ? 'ol' : 'ul'}>${items.map(item => `<li>${inlineToHtml(item)}</li>`).join('')}</${ordered ? 'ol' : 'ul'}>`);
      continue;
    }

    if (/^\s*\|?.+\|.*$/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) {
      const split = value => value.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim());
      const headers = split(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) { rows.push(split(lines[i++])); }
      output.push(`<table><thead><tr>${headers.map(cell => `<th>${inlineToHtml(cell)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${headers.map((_, index) => `<td>${inlineToHtml(row[index] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
      continue;
    }

    const paragraph = [line]; i++;
    while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|~~~|\s*>|\s*[-+*]\s|\s*\d+[.)]\s|\s*:::+)/.test(lines[i])) paragraph.push(lines[i++]);
    output.push(`<p>${inlineToHtml(paragraph.join('\n').replace(/\n/g, ' '))}</p>`);
  }
  if (definitions.size) {
    const items = [...definitions.entries()].map(([id, note]) => `<div class="pme-footnote-definition" contenteditable="false" data-footnote-definition="${escapeHtml(id)}" data-note="${encodeBase64Utf8(note)}" id="footnote-${escapeHtml(id)}"><span class="footnote-label">${escapeHtml(id)}</span><span class="footnote-text">${inlineToHtml(note.replace(/\n/g, ' '))}</span></div>`).join('');
    output.push(`<section class="pme-footnotes" contenteditable="false"><h3>Footnotes</h3>${items}</section>`);
  }
  return output.join('\n');
}

function serializeInline(node) {
  if (node.nodeType === Node.TEXT_NODE) return escapeMarkdownText(node.nodeValue);
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node;
  if (el.dataset.raw) return decodeBase64Utf8(el.dataset.raw);
  if (el.classList.contains('pme-citation')) return decodeBase64Utf8(el.dataset.citation || '');
  if (el.classList.contains('pme-footnote-ref')) return `[^${el.dataset.footnoteRef || ''}]`;
  if (el.classList.contains('pme-footnote-inline')) return `^[${decodeBase64Utf8(el.dataset.note || '')}]`;
  if (el.classList.contains('pme-math')) {
    const latex = decodeBase64Utf8(el.dataset.latex || ''); const delimiter = el.dataset.mathDelimiter || '$';
    return delimiter === '\\(' ? `\\(${latex}\\)` : `$${latex}$`;
  }
  if (el.tagName === 'BR') return '  \n';
  const inner = [...el.childNodes].map(serializeInline).join('');
  switch (el.tagName) {
    case 'STRONG': case 'B': return `**${inner}**`;
    case 'EM': case 'I': return `*${inner}*`;
    case 'DEL': case 'S': return `~~${inner}~~`;
    case 'CODE': return `\`${el.textContent.replace(/`/g, '\\`')}\``;
    case 'A': return `[${inner}](${el.getAttribute('href') || ''}${el.title ? ` "${el.title}"` : ''})`;
    case 'IMG': return `![${el.alt || ''}](${el.getAttribute('src') || ''}${el.title ? ` "${el.title}"` : ''})`;
    default: return inner;
  }
}

function serializeBlock(node) {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent.trim() ? escapeMarkdownBlockPrefixes(serializeInline(node)) : '';
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node;
  if (el.dataset.raw) return decodeBase64Utf8(el.dataset.raw);
  // Citation tokens can appear as direct children of the editor root after
  // insertion into an empty canvas. Preserve the Pandoc source rather than
  // serializing the human-readable citation preview.
  if (el.classList.contains('pme-citation')) return serializeInline(el);
  if (el.classList.contains('pme-math-display')) {
    const latex = decodeBase64Utf8(el.dataset.latex || ''); const delimiter = el.dataset.mathDelimiter || '$$';
    return delimiter === '\\[' ? `\\[\n${latex}\n\\]` : `$$\n${latex}\n$$`;
  }
  // Inline math is normally serialized by serializeInline() while nested in
  // a paragraph. Insert-at-end can also leave the math span as a direct child
  // of the contenteditable root; without this branch the generic block
  // serializer walks its fallback text and drops the required dollar signs.
  if (el.classList.contains('pme-math')) return serializeInline(el);
  if (el.classList.contains('pme-footnotes')) return [...el.children].filter(child => child.dataset.footnoteDefinition).map(serializeBlock).join('\n');
  if (el.dataset.footnoteDefinition) {
    const id = el.dataset.footnoteDefinition; const note = decodeBase64Utf8(el.dataset.note || '');
    return `[^${id}]: ${note.split('\n').map((part, index) => index ? `\n    ${part}` : part).join('')}`;
  }
  if (el.dataset.generated) return '';
  const attrs = el.dataset.pandocAttrs ? ` ${decodeBase64Utf8(el.dataset.pandocAttrs)}` : '';
  const children = [...el.childNodes].map(child => serializeBlock(child)).filter(value => value !== '').join('\n');
  if (/^H[1-6]$/.test(el.tagName)) return `${'#'.repeat(Number(el.tagName[1]))} ${[...el.childNodes].map(serializeInline).join('')}${attrs}`;
  if (el.tagName === 'P') return escapeMarkdownBlockPrefixes([...el.childNodes].map(serializeInline).join(''));
  if (el.tagName === 'DIV' && ![...el.children].some(child =>
    ['DIV', 'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'PRE', 'BLOCKQUOTE', 'TABLE', 'HR'].includes(child.tagName)
  )) return escapeMarkdownBlockPrefixes(serializeInline(el));
  if (el.tagName === 'PRE') {
    const info = el.dataset.fenceInfo ? decodeBase64Utf8(el.dataset.fenceInfo) : (el.dataset.language || '');
    const marker = el.dataset.fenceMarker ? decodeBase64Utf8(el.dataset.fenceMarker) : '```';
    return `${marker}${info ? info : ''}\n${el.textContent.replace(/\n+$/g, '')}\n${marker}`;
  }
  if (el.tagName === 'UL' || el.tagName === 'OL') {
    return [...el.children].map((item, index) => `${el.tagName === 'UL' ? '-' : `${index + 1}.`} ${[...item.childNodes].map(serializeInline).join('')}`).join('\n');
  }
  if (el.tagName === 'BLOCKQUOTE') return children.split('\n').map(line => `> ${line}`).join('\n');
  if (el.tagName === 'HR') return '---';
  if (el.tagName === 'TABLE') {
    const rows = [...el.querySelectorAll('tr')].map(row => `| ${[...row.children].map(cell => serializeInline(cell).replace(/\|/g, '\\|')).join(' | ')} |`);
    if (!rows.length) return '';
    const count = el.querySelectorAll('thead th').length || el.querySelectorAll('tr:first-child td').length;
    const divider = `| ${Array.from({ length: count }, () => '---').join(' | ')} |`;
    return [rows[0], divider, ...rows.slice(1)].join('\n');
  }
  return children;
}

export function htmlToMarkdown(root) {
  return [...root.childNodes].map(serializeBlock).filter(value => value !== '').join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function findUnsupportedConstructs(markdown = '') {
  const issues = [];
  const patterns = [
    [/^\s*:::+/m, 'Fenced Divs are preserved as source placeholders.'],
    [/^\s*\\begin\{/m, 'Raw LaTeX environments are preserved as source placeholders.'],
    [/^\s*<\/?[A-Za-z][\w:-]*(?:\s|>|\/)/m, 'Raw HTML is preserved as source; it is not executed in the editor.'],
    [/<[^>]+>/, 'Some embedded markup may require source editing.']
  ];
  for (const [pattern, message] of patterns) if (pattern.test(markdown)) issues.push(message);
  return [...new Set(issues)];
}
, '^', '@', '[', ']', '<', '>', '#', '-', '+', '.', ':'
]);

const INLINE_TEXT_PUNCTUATION = new Set([
  '\\', String.fromCharCode(96), '*', '_', '~', '!', '

function inlineToHtml(input) {
  let text = String(input);
  const tokens = [];
  const stash = html => {
    const key = `\u0000PME${tokens.length}\u0000`;
    tokens.push(html);
    return key;
  };
  text = text.replace(/!\[([^\]]*)\]\(([^\s)]+)(?:\s+"([^"]*)")?\)/g, (_, alt, url, title) => stash(`<img src="${escapeHtml(safeUrl(url))}" alt="${escapeHtml(alt)}" ${title ? `title="${escapeHtml(title)}"` : ''}>`));
  text = text.replace(/\[([^\]]+)\]\(([^\s)]+)(?:\s+"([^"]*)")?\)/g, (_, label, url, title) => stash(`<a href="${escapeHtml(safeUrl(url))}" target="_blank" rel="noopener noreferrer" ${title ? `title="${escapeHtml(title)}"` : ''}>${inlineToHtml(label)}</a>`));
  // Protect backslash-escaped Markdown punctuation before applying formatting
  // patterns, so escaped markers remain literal text during source rendering.
  text = text.replace(/\\([\\`*_~])/g, (_, character) => stash(escapeHtml(character)));
  text = text.replace(/`([^`\n]+)`/g, (_, code) => stash(`<code>${escapeHtml(code)}</code>`));
  text = text.replace(/\\\(([^\n]+?)\\\)/g, (_, math) => stash(mathNodeHtml(math, false, '\\(')));
  text = text.replace(/\$([^$\n]+)\$/g, (_, math) => stash(mathNodeHtml(math, false, '$')));
  text = text.replace(/\^\[([^\]]+)\]/g, (_, note) => stash(`<span class="pme-footnote-inline" contenteditable="false" data-note="${encodeBase64Utf8(note)}" title="Edit inline footnote">${escapeHtml(note)}</span>`));
  text = text.replace(/\[\^([^\]]+)\]/g, (_, id) => stash(`<sup class="pme-footnote-ref" contenteditable="false" data-footnote-ref="${escapeHtml(id)}">${escapeHtml(id)}</sup>`));
  text = text.replace(/\[[^\]\n]*@[^\]\n]+\]/g, value => stash(makeCitationHtml(value)));
  text = text.replace(/(?<![\w\\])@(?:\{([^}]+)\}|([A-Za-z0-9_:.#$%&+?<>~/\-]+))/g, (value) => stash(makeCitationHtml(value)));
  text = text.replace(/\\[A-Za-z]+\b/g, value => stash(rawInline(value)));
  text = escapeHtml(text);
  text = text.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
  text = text.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  text = text.replace(/_([^_\n]+)_/g, '<em>$1</em>');
  text = text.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
  text = text.replace(/\u0000PME(\d+)\u0000/g, (_, index) => tokens[Number(index)] ?? '');
  return text;
}

function getAttrTail(line) {
  const match = line.match(/\s+(\{[^{}]*\})\s*$/);
  if (!match) return { text: line, attrs: '' };
  return { text: line.slice(0, match.index), attrs: match[1] };
}

function attrsToHtml(attrs) {
  if (!attrs) return '';
  const id = attrs.match(/#([\w-]+)/)?.[1];
  const classes = [...attrs.matchAll(/\.([\w-]+)/g)].map(item => item[1]);
  return `${id ? ` id="${escapeHtml(id)}"` : ''}${classes.length ? ` class="${escapeHtml(classes.join(' '))}"` : ''} data-pandoc-attrs="${encodeBase64Utf8(attrs)}"`;
}

export function markdownToHtml(markdown = '') {
  const { body: rawBody } = splitFrontmatter(markdown);
  const { body, definitions } = extractFootnoteDefinitions(rawBody);
  const lines = body.replace(/\r\n?/g, '\n').split('\n');
  const output = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }

    const fence = line.match(/^\s*(```+|~~~+)(.*)$/);
    if (fence) {
      const marker = fence[1];
      const fenceInfo = (fence[2] || '').trim();
      const language = fenceInfo.match(/^\{?\.?([A-Za-z0-9_+#.-]+)/)?.[1] || '';
      const block = [line]; i++;
      while (i < lines.length && !new RegExp(`^\\s*${marker[0]}{${marker.length},}\\s*$`).test(lines[i])) block.push(lines[i++]);
      if (i < lines.length) block.push(lines[i++]);
      const code = block.slice(1, -1).join('\n');
      output.push(`<pre data-language="${escapeHtml(language)}" data-fence-info="${encodeBase64Utf8(fenceInfo)}" data-fence-marker="${encodeBase64Utf8(marker)}"><code>${escapeHtml(code)}</code></pre>`);
      continue;
    }

    const singleLineMath = line.match(/^\s*(\$\$)(.+?)\$\$\s*$/) || line.match(/^\s*(\\\[)(.+?)\\\]\s*$/);
    if (singleLineMath) {
      output.push(mathBlockToHtml(singleLineMath[2].trim(), singleLineMath[1]));
      i++; continue;
    }

    if (/^\s*(\$\$|\\\[)\s*$/.test(line)) {
      const opener = line.trim(); const closer = opener === '$$' ? '$$' : '\\]';
      const block = []; i++;
      while (i < lines.length && lines[i].trim() !== closer) block.push(lines[i++]);
      if (i < lines.length) i++;
      output.push(mathBlockToHtml(block.join('\n').trim(), opener));
      continue;
    }

    if (/^\s*(:::+|~~~)\s*/.test(line) || /^\s*\[\^[^\]]+\]:/.test(line) || /^\s*<\/?[A-Za-z][\w:-]*(?:\s|>|\/)/.test(line) || /^\s*\\begin\{/.test(line)) {
      const block = [line];
      const divStart = /^\s*:::+/.test(line);
      const divMarker = line.match(/^\s*(:::+)/)?.[1];
      i++;
      if (divStart) {
        let depth = 1;
        while (i < lines.length && depth > 0) {
          if (new RegExp(`^\\s*${divMarker}`).test(lines[i])) depth++;
          if (new RegExp(`^\\s*${divMarker}\\s*$`).test(lines[i])) depth--;
          block.push(lines[i++]);
        }
      } else if (/^\s*\[\^[^\]]+\]:/.test(line)) {
        while (i < lines.length && /^\s{2,}/.test(lines[i])) block.push(lines[i++]);
      } else {
        while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|~~~)/.test(lines[i])) block.push(lines[i++]);
      }
      output.push(rawBlock(block.join('\n')));
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      const { text, attrs } = getAttrTail(heading[2]);
      const level = heading[1].length;
      output.push(`<h${level}${attrsToHtml(attrs)}>${inlineToHtml(text)}</h${level}>`);
      i++; continue;
    }

    if (/^\s*(---+|\*\*\*+|___+)\s*$/.test(line)) { output.push('<hr>'); i++; continue; }

    if (/^\s*>/.test(line)) {
      const quote = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) quote.push(lines[i++].replace(/^\s*> ?/, ''));
      output.push(`<blockquote>${markdownToHtml(quote.join('\n')).replace(/^<div[^>]*>|<\/div>$/g, '')}</blockquote>`);
      continue;
    }

    if (/^\s*[-+*]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const items = [];
      while (i < lines.length && (ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-+*]\s+/).test(lines[i])) {
        items.push(lines[i].replace(/^\s*(?:[-+*]|\d+[.)])\s+/, ''));
        i++;
      }
      output.push(`<${ordered ? 'ol' : 'ul'}>${items.map(item => `<li>${inlineToHtml(item)}</li>`).join('')}</${ordered ? 'ol' : 'ul'}>`);
      continue;
    }

    if (/^\s*\|?.+\|.*$/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) {
      const split = value => value.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim());
      const headers = split(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) { rows.push(split(lines[i++])); }
      output.push(`<table><thead><tr>${headers.map(cell => `<th>${inlineToHtml(cell)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${headers.map((_, index) => `<td>${inlineToHtml(row[index] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
      continue;
    }

    const paragraph = [line]; i++;
    while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|~~~|\s*>|\s*[-+*]\s|\s*\d+[.)]\s|\s*:::+)/.test(lines[i])) paragraph.push(lines[i++]);
    output.push(`<p>${inlineToHtml(paragraph.join('\n').replace(/\n/g, ' '))}</p>`);
  }
  if (definitions.size) {
    const items = [...definitions.entries()].map(([id, note]) => `<div class="pme-footnote-definition" contenteditable="false" data-footnote-definition="${escapeHtml(id)}" data-note="${encodeBase64Utf8(note)}" id="footnote-${escapeHtml(id)}"><span class="footnote-label">${escapeHtml(id)}</span><span class="footnote-text">${inlineToHtml(note.replace(/\n/g, ' '))}</span></div>`).join('');
    output.push(`<section class="pme-footnotes" contenteditable="false"><h3>Footnotes</h3>${items}</section>`);
  }
  return output.join('\n');
}

function serializeInline(node) {
  if (node.nodeType === Node.TEXT_NODE) return node.nodeValue.replace(/\\/g, '\\\\').replace(/([*_`~])/g, '\\$1');
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node;
  if (el.dataset.raw) return decodeBase64Utf8(el.dataset.raw);
  if (el.classList.contains('pme-citation')) return decodeBase64Utf8(el.dataset.citation || '');
  if (el.classList.contains('pme-footnote-ref')) return `[^${el.dataset.footnoteRef || ''}]`;
  if (el.classList.contains('pme-footnote-inline')) return `^[${decodeBase64Utf8(el.dataset.note || '')}]`;
  if (el.classList.contains('pme-math')) {
    const latex = decodeBase64Utf8(el.dataset.latex || ''); const delimiter = el.dataset.mathDelimiter || '$';
    return delimiter === '\\(' ? `\\(${latex}\\)` : `$${latex}$`;
  }
  if (el.tagName === 'BR') return '  \n';
  const inner = [...el.childNodes].map(serializeInline).join('');
  switch (el.tagName) {
    case 'STRONG': case 'B': return `**${inner}**`;
    case 'EM': case 'I': return `*${inner}*`;
    case 'DEL': case 'S': return `~~${inner}~~`;
    case 'CODE': return `\`${el.textContent.replace(/`/g, '\\`')}\``;
    case 'A': return `[${inner}](${el.getAttribute('href') || ''}${el.title ? ` "${el.title}"` : ''})`;
    case 'IMG': return `![${el.alt || ''}](${el.getAttribute('src') || ''}${el.title ? ` "${el.title}"` : ''})`;
    default: return inner;
  }
}

function serializeBlock(node) {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent.trim() ? node.textContent : '';
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node;
  if (el.dataset.raw) return decodeBase64Utf8(el.dataset.raw);
  // Citation tokens can appear as direct children of the editor root after
  // insertion into an empty canvas. Preserve the Pandoc source rather than
  // serializing the human-readable citation preview.
  if (el.classList.contains('pme-citation')) return serializeInline(el);
  if (el.classList.contains('pme-math-display')) {
    const latex = decodeBase64Utf8(el.dataset.latex || ''); const delimiter = el.dataset.mathDelimiter || '$$';
    return delimiter === '\\[' ? `\\[\n${latex}\n\\]` : `$$\n${latex}\n$$`;
  }
  // Inline math is normally serialized by serializeInline() while nested in
  // a paragraph. Insert-at-end can also leave the math span as a direct child
  // of the contenteditable root; without this branch the generic block
  // serializer walks its fallback text and drops the required dollar signs.
  if (el.classList.contains('pme-math')) return serializeInline(el);
  if (el.classList.contains('pme-footnotes')) return [...el.children].filter(child => child.dataset.footnoteDefinition).map(serializeBlock).join('\n');
  if (el.dataset.footnoteDefinition) {
    const id = el.dataset.footnoteDefinition; const note = decodeBase64Utf8(el.dataset.note || '');
    return `[^${id}]: ${note.split('\n').map((part, index) => index ? `\n    ${part}` : part).join('')}`;
  }
  if (el.dataset.generated) return '';
  const attrs = el.dataset.pandocAttrs ? ` ${decodeBase64Utf8(el.dataset.pandocAttrs)}` : '';
  const children = [...el.childNodes].map(child => serializeBlock(child)).filter(value => value !== '').join('\n');
  if (/^H[1-6]$/.test(el.tagName)) return `${'#'.repeat(Number(el.tagName[1]))} ${[...el.childNodes].map(serializeInline).join('')}${attrs}`;
  if (el.tagName === 'P') return [...el.childNodes].map(serializeInline).join('');
  if (el.tagName === 'PRE') {
    const info = el.dataset.fenceInfo ? decodeBase64Utf8(el.dataset.fenceInfo) : (el.dataset.language || '');
    const marker = el.dataset.fenceMarker ? decodeBase64Utf8(el.dataset.fenceMarker) : '```';
    return `${marker}${info ? info : ''}\n${el.textContent.replace(/\n+$/g, '')}\n${marker}`;
  }
  if (el.tagName === 'UL' || el.tagName === 'OL') {
    return [...el.children].map((item, index) => `${el.tagName === 'UL' ? '-' : `${index + 1}.`} ${[...item.childNodes].map(serializeInline).join('')}`).join('\n');
  }
  if (el.tagName === 'BLOCKQUOTE') return children.split('\n').map(line => `> ${line}`).join('\n');
  if (el.tagName === 'HR') return '---';
  if (el.tagName === 'TABLE') {
    const rows = [...el.querySelectorAll('tr')].map(row => `| ${[...row.children].map(cell => serializeInline(cell).replace(/\|/g, '\\|')).join(' | ')} |`);
    if (!rows.length) return '';
    const count = el.querySelectorAll('thead th').length || el.querySelectorAll('tr:first-child td').length;
    const divider = `| ${Array.from({ length: count }, () => '---').join(' | ')} |`;
    return [rows[0], divider, ...rows.slice(1)].join('\n');
  }
  return children;
}

export function htmlToMarkdown(root) {
  return [...root.childNodes].map(serializeBlock).filter(value => value !== '').join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function findUnsupportedConstructs(markdown = '') {
  const issues = [];
  const patterns = [
    [/^\s*:::+/m, 'Fenced Divs are preserved as source placeholders.'],
    [/^\s*\\begin\{/m, 'Raw LaTeX environments are preserved as source placeholders.'],
    [/^\s*<\/?[A-Za-z][\w:-]*(?:\s|>|\/)/m, 'Raw HTML is preserved as source; it is not executed in the editor.'],
    [/<[^>]+>/, 'Some embedded markup may require source editing.']
  ];
  for (const [pattern, message] of patterns) if (pattern.test(markdown)) issues.push(message);
  return [...new Set(issues)];
}
, '^', '@', '[', ']', '<', '>'
]);

function escapeMarkdownText(value = '') {
  return [...String(value)].map(character =>
    INLINE_TEXT_PUNCTUATION.has(character) ? '\\' + character : character
  ).join('');
}

function escapeMarkdownBlockPrefixes(value = '') {
  return String(value)
    .replace(/^([ \t]{0,3})(#{1,6}|>|[-+])(?=[ \t])/gm, (_, indent, marker) => indent + '\\' + marker)
    .replace(/^([ \t]{0,3})(\d+)([.)])(?=[ \t])/gm, (_, indent, number, marker) => indent + number + '\\' + marker)
    .replace(/^([ \t]{0,3})(:::+|:)(?=[ \t]|$)/gm, (_, indent, marker) => indent + '\\' + marker[0] + marker.slice(1))
    .replace(/^([ \t]{0,3})(-{3,})([ \t]*)$/gm, (_, indent, marker, trailing) => indent + '\\-' + marker.slice(1) + trailing);
}

function inlineToHtml(input) {
  let text = String(input);
  const tokens = [];
  const stash = html => {
    const key = `\u0000PME${tokens.length}\u0000`;
    tokens.push(html);
    return key;
  };
  text = text.replace(/!\[([^\]]*)\]\(([^\s)]+)(?:\s+"([^"]*)")?\)/g, (_, alt, url, title) => stash(`<img src="${escapeHtml(safeUrl(url))}" alt="${escapeHtml(alt)}" ${title ? `title="${escapeHtml(title)}"` : ''}>`));
  text = text.replace(/\[([^\]]+)\]\(([^\s)]+)(?:\s+"([^"]*)")?\)/g, (_, label, url, title) => stash(`<a href="${escapeHtml(safeUrl(url))}" target="_blank" rel="noopener noreferrer" ${title ? `title="${escapeHtml(title)}"` : ''}>${inlineToHtml(label)}</a>`));
  // Protect backslash-escaped Markdown punctuation before applying formatting
  // patterns, so escaped markers remain literal text during source rendering.
  text = text.replace(/\\([\\`*_~])/g, (_, character) => stash(escapeHtml(character)));
  text = text.replace(/`([^`\n]+)`/g, (_, code) => stash(`<code>${escapeHtml(code)}</code>`));
  text = text.replace(/\\\(([^\n]+?)\\\)/g, (_, math) => stash(mathNodeHtml(math, false, '\\(')));
  text = text.replace(/\$([^$\n]+)\$/g, (_, math) => stash(mathNodeHtml(math, false, '$')));
  text = text.replace(/\^\[([^\]]+)\]/g, (_, note) => stash(`<span class="pme-footnote-inline" contenteditable="false" data-note="${encodeBase64Utf8(note)}" title="Edit inline footnote">${escapeHtml(note)}</span>`));
  text = text.replace(/\[\^([^\]]+)\]/g, (_, id) => stash(`<sup class="pme-footnote-ref" contenteditable="false" data-footnote-ref="${escapeHtml(id)}">${escapeHtml(id)}</sup>`));
  text = text.replace(/\[[^\]\n]*@[^\]\n]+\]/g, value => stash(makeCitationHtml(value)));
  text = text.replace(/(?<![\w\\])@(?:\{([^}]+)\}|([A-Za-z0-9_:.#$%&+?<>~/\-]+))/g, (value) => stash(makeCitationHtml(value)));
  text = text.replace(/\\[A-Za-z]+\b/g, value => stash(rawInline(value)));
  text = escapeHtml(text);
  text = text.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
  text = text.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  text = text.replace(/_([^_\n]+)_/g, '<em>$1</em>');
  text = text.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
  text = text.replace(/\u0000PME(\d+)\u0000/g, (_, index) => tokens[Number(index)] ?? '');
  return text;
}

function getAttrTail(line) {
  const match = line.match(/\s+(\{[^{}]*\})\s*$/);
  if (!match) return { text: line, attrs: '' };
  return { text: line.slice(0, match.index), attrs: match[1] };
}

function attrsToHtml(attrs) {
  if (!attrs) return '';
  const id = attrs.match(/#([\w-]+)/)?.[1];
  const classes = [...attrs.matchAll(/\.([\w-]+)/g)].map(item => item[1]);
  return `${id ? ` id="${escapeHtml(id)}"` : ''}${classes.length ? ` class="${escapeHtml(classes.join(' '))}"` : ''} data-pandoc-attrs="${encodeBase64Utf8(attrs)}"`;
}

export function markdownToHtml(markdown = '') {
  const { body: rawBody } = splitFrontmatter(markdown);
  const { body, definitions } = extractFootnoteDefinitions(rawBody);
  const lines = body.replace(/\r\n?/g, '\n').split('\n');
  const output = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }

    const fence = line.match(/^\s*(```+|~~~+)(.*)$/);
    if (fence) {
      const marker = fence[1];
      const fenceInfo = (fence[2] || '').trim();
      const language = fenceInfo.match(/^\{?\.?([A-Za-z0-9_+#.-]+)/)?.[1] || '';
      const block = [line]; i++;
      while (i < lines.length && !new RegExp(`^\\s*${marker[0]}{${marker.length},}\\s*$`).test(lines[i])) block.push(lines[i++]);
      if (i < lines.length) block.push(lines[i++]);
      const code = block.slice(1, -1).join('\n');
      output.push(`<pre data-language="${escapeHtml(language)}" data-fence-info="${encodeBase64Utf8(fenceInfo)}" data-fence-marker="${encodeBase64Utf8(marker)}"><code>${escapeHtml(code)}</code></pre>`);
      continue;
    }

    const singleLineMath = line.match(/^\s*(\$\$)(.+?)\$\$\s*$/) || line.match(/^\s*(\\\[)(.+?)\\\]\s*$/);
    if (singleLineMath) {
      output.push(mathBlockToHtml(singleLineMath[2].trim(), singleLineMath[1]));
      i++; continue;
    }

    if (/^\s*(\$\$|\\\[)\s*$/.test(line)) {
      const opener = line.trim(); const closer = opener === '$$' ? '$$' : '\\]';
      const block = []; i++;
      while (i < lines.length && lines[i].trim() !== closer) block.push(lines[i++]);
      if (i < lines.length) i++;
      output.push(mathBlockToHtml(block.join('\n').trim(), opener));
      continue;
    }

    if (/^\s*(:::+|~~~)\s*/.test(line) || /^\s*\[\^[^\]]+\]:/.test(line) || /^\s*<\/?[A-Za-z][\w:-]*(?:\s|>|\/)/.test(line) || /^\s*\\begin\{/.test(line)) {
      const block = [line];
      const divStart = /^\s*:::+/.test(line);
      const divMarker = line.match(/^\s*(:::+)/)?.[1];
      i++;
      if (divStart) {
        let depth = 1;
        while (i < lines.length && depth > 0) {
          if (new RegExp(`^\\s*${divMarker}`).test(lines[i])) depth++;
          if (new RegExp(`^\\s*${divMarker}\\s*$`).test(lines[i])) depth--;
          block.push(lines[i++]);
        }
      } else if (/^\s*\[\^[^\]]+\]:/.test(line)) {
        while (i < lines.length && /^\s{2,}/.test(lines[i])) block.push(lines[i++]);
      } else {
        while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|~~~)/.test(lines[i])) block.push(lines[i++]);
      }
      output.push(rawBlock(block.join('\n')));
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      const { text, attrs } = getAttrTail(heading[2]);
      const level = heading[1].length;
      output.push(`<h${level}${attrsToHtml(attrs)}>${inlineToHtml(text)}</h${level}>`);
      i++; continue;
    }

    if (/^\s*(---+|\*\*\*+|___+)\s*$/.test(line)) { output.push('<hr>'); i++; continue; }

    if (/^\s*>/.test(line)) {
      const quote = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) quote.push(lines[i++].replace(/^\s*> ?/, ''));
      output.push(`<blockquote>${markdownToHtml(quote.join('\n')).replace(/^<div[^>]*>|<\/div>$/g, '')}</blockquote>`);
      continue;
    }

    if (/^\s*[-+*]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const items = [];
      while (i < lines.length && (ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-+*]\s+/).test(lines[i])) {
        items.push(lines[i].replace(/^\s*(?:[-+*]|\d+[.)])\s+/, ''));
        i++;
      }
      output.push(`<${ordered ? 'ol' : 'ul'}>${items.map(item => `<li>${inlineToHtml(item)}</li>`).join('')}</${ordered ? 'ol' : 'ul'}>`);
      continue;
    }

    if (/^\s*\|?.+\|.*$/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) {
      const split = value => value.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim());
      const headers = split(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) { rows.push(split(lines[i++])); }
      output.push(`<table><thead><tr>${headers.map(cell => `<th>${inlineToHtml(cell)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${headers.map((_, index) => `<td>${inlineToHtml(row[index] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
      continue;
    }

    const paragraph = [line]; i++;
    while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|~~~|\s*>|\s*[-+*]\s|\s*\d+[.)]\s|\s*:::+)/.test(lines[i])) paragraph.push(lines[i++]);
    output.push(`<p>${inlineToHtml(paragraph.join('\n').replace(/\n/g, ' '))}</p>`);
  }
  if (definitions.size) {
    const items = [...definitions.entries()].map(([id, note]) => `<div class="pme-footnote-definition" contenteditable="false" data-footnote-definition="${escapeHtml(id)}" data-note="${encodeBase64Utf8(note)}" id="footnote-${escapeHtml(id)}"><span class="footnote-label">${escapeHtml(id)}</span><span class="footnote-text">${inlineToHtml(note.replace(/\n/g, ' '))}</span></div>`).join('');
    output.push(`<section class="pme-footnotes" contenteditable="false"><h3>Footnotes</h3>${items}</section>`);
  }
  return output.join('\n');
}

function serializeInline(node) {
  if (node.nodeType === Node.TEXT_NODE) return node.nodeValue.replace(/\\/g, '\\\\').replace(/([*_`~])/g, '\\$1');
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node;
  if (el.dataset.raw) return decodeBase64Utf8(el.dataset.raw);
  if (el.classList.contains('pme-citation')) return decodeBase64Utf8(el.dataset.citation || '');
  if (el.classList.contains('pme-footnote-ref')) return `[^${el.dataset.footnoteRef || ''}]`;
  if (el.classList.contains('pme-footnote-inline')) return `^[${decodeBase64Utf8(el.dataset.note || '')}]`;
  if (el.classList.contains('pme-math')) {
    const latex = decodeBase64Utf8(el.dataset.latex || ''); const delimiter = el.dataset.mathDelimiter || '$';
    return delimiter === '\\(' ? `\\(${latex}\\)` : `$${latex}$`;
  }
  if (el.tagName === 'BR') return '  \n';
  const inner = [...el.childNodes].map(serializeInline).join('');
  switch (el.tagName) {
    case 'STRONG': case 'B': return `**${inner}**`;
    case 'EM': case 'I': return `*${inner}*`;
    case 'DEL': case 'S': return `~~${inner}~~`;
    case 'CODE': return `\`${el.textContent.replace(/`/g, '\\`')}\``;
    case 'A': return `[${inner}](${el.getAttribute('href') || ''}${el.title ? ` "${el.title}"` : ''})`;
    case 'IMG': return `![${el.alt || ''}](${el.getAttribute('src') || ''}${el.title ? ` "${el.title}"` : ''})`;
    default: return inner;
  }
}

function serializeBlock(node) {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent.trim() ? node.textContent : '';
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node;
  if (el.dataset.raw) return decodeBase64Utf8(el.dataset.raw);
  // Citation tokens can appear as direct children of the editor root after
  // insertion into an empty canvas. Preserve the Pandoc source rather than
  // serializing the human-readable citation preview.
  if (el.classList.contains('pme-citation')) return serializeInline(el);
  if (el.classList.contains('pme-math-display')) {
    const latex = decodeBase64Utf8(el.dataset.latex || ''); const delimiter = el.dataset.mathDelimiter || '$$';
    return delimiter === '\\[' ? `\\[\n${latex}\n\\]` : `$$\n${latex}\n$$`;
  }
  // Inline math is normally serialized by serializeInline() while nested in
  // a paragraph. Insert-at-end can also leave the math span as a direct child
  // of the contenteditable root; without this branch the generic block
  // serializer walks its fallback text and drops the required dollar signs.
  if (el.classList.contains('pme-math')) return serializeInline(el);
  if (el.classList.contains('pme-footnotes')) return [...el.children].filter(child => child.dataset.footnoteDefinition).map(serializeBlock).join('\n');
  if (el.dataset.footnoteDefinition) {
    const id = el.dataset.footnoteDefinition; const note = decodeBase64Utf8(el.dataset.note || '');
    return `[^${id}]: ${note.split('\n').map((part, index) => index ? `\n    ${part}` : part).join('')}`;
  }
  if (el.dataset.generated) return '';
  const attrs = el.dataset.pandocAttrs ? ` ${decodeBase64Utf8(el.dataset.pandocAttrs)}` : '';
  const children = [...el.childNodes].map(child => serializeBlock(child)).filter(value => value !== '').join('\n');
  if (/^H[1-6]$/.test(el.tagName)) return `${'#'.repeat(Number(el.tagName[1]))} ${[...el.childNodes].map(serializeInline).join('')}${attrs}`;
  if (el.tagName === 'P') return [...el.childNodes].map(serializeInline).join('');
  if (el.tagName === 'PRE') {
    const info = el.dataset.fenceInfo ? decodeBase64Utf8(el.dataset.fenceInfo) : (el.dataset.language || '');
    const marker = el.dataset.fenceMarker ? decodeBase64Utf8(el.dataset.fenceMarker) : '```';
    return `${marker}${info ? info : ''}\n${el.textContent.replace(/\n+$/g, '')}\n${marker}`;
  }
  if (el.tagName === 'UL' || el.tagName === 'OL') {
    return [...el.children].map((item, index) => `${el.tagName === 'UL' ? '-' : `${index + 1}.`} ${[...item.childNodes].map(serializeInline).join('')}`).join('\n');
  }
  if (el.tagName === 'BLOCKQUOTE') return children.split('\n').map(line => `> ${line}`).join('\n');
  if (el.tagName === 'HR') return '---';
  if (el.tagName === 'TABLE') {
    const rows = [...el.querySelectorAll('tr')].map(row => `| ${[...row.children].map(cell => serializeInline(cell).replace(/\|/g, '\\|')).join(' | ')} |`);
    if (!rows.length) return '';
    const count = el.querySelectorAll('thead th').length || el.querySelectorAll('tr:first-child td').length;
    const divider = `| ${Array.from({ length: count }, () => '---').join(' | ')} |`;
    return [rows[0], divider, ...rows.slice(1)].join('\n');
  }
  return children;
}

export function htmlToMarkdown(root) {
  return [...root.childNodes].map(serializeBlock).filter(value => value !== '').join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function findUnsupportedConstructs(markdown = '') {
  const issues = [];
  const patterns = [
    [/^\s*:::+/m, 'Fenced Divs are preserved as source placeholders.'],
    [/^\s*\\begin\{/m, 'Raw LaTeX environments are preserved as source placeholders.'],
    [/^\s*<\/?[A-Za-z][\w:-]*(?:\s|>|\/)/m, 'Raw HTML is preserved as source; it is not executed in the editor.'],
    [/<[^>]+>/, 'Some embedded markup may require source editing.']
  ];
  for (const [pattern, message] of patterns) if (pattern.test(markdown)) issues.push(message);
  return [...new Set(issues)];
}
