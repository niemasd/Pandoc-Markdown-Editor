/**
 * Curated Pandoc writers exposed by the browser export dialog.
 * PDF is intentionally omitted: Pandoc WASM cannot launch the external PDF
 * engines required to produce a PDF document.
 */
export const PANDOC_EXPORT_FORMAT_GROUPS = [
  {
    label: 'Common document formats',
    formats: [
      { id: 'plain', label: 'Plain text (TXT)', extension: 'txt', mimeType: 'text/plain;charset=utf-8', standalone: false },
      { id: 'docx', label: 'Microsoft Word (DOCX)', extension: 'docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', standalone: true },
      { id: 'html', label: 'HTML document', extension: 'html', mimeType: 'text/html;charset=utf-8', standalone: true },
      { id: 'rtf', label: 'Rich Text Format (RTF)', extension: 'rtf', mimeType: 'application/rtf', standalone: true }
    ]
  },
  {
    label: 'Additional document formats',
    formats: [
      { id: 'odt', label: 'OpenDocument Text (ODT)', extension: 'odt', mimeType: 'application/vnd.oasis.opendocument.text', standalone: true },
      { id: 'epub', label: 'EPUB ebook', extension: 'epub', mimeType: 'application/epub+zip', standalone: true }
    ]
  },
  {
    label: 'Presentations',
    formats: [
      { id: 'pptx', label: 'PowerPoint presentation (PPTX)', extension: 'pptx', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', standalone: true }
    ]
  },
  {
    label: 'Typesetting source',
    formats: [
      { id: 'latex', label: 'LaTeX source', extension: 'tex', mimeType: 'text/x-tex;charset=utf-8', standalone: true },
      { id: 'typst', label: 'Typst source', extension: 'typ', mimeType: 'text/plain;charset=utf-8', standalone: true }
    ]
  },
  {
    label: 'Other markup formats',
    formats: [
      { id: 'asciidoc', label: 'AsciiDoc', extension: 'adoc', mimeType: 'text/plain;charset=utf-8', standalone: false },
      { id: 'rst', label: 'reStructuredText', extension: 'rst', mimeType: 'text/plain;charset=utf-8', standalone: false },
      { id: 'org', label: 'Emacs Org mode', extension: 'org', mimeType: 'text/plain;charset=utf-8', standalone: false },
      { id: 'mediawiki', label: 'MediaWiki markup', extension: 'wiki', mimeType: 'text/plain;charset=utf-8', standalone: false },
      { id: 'textile', label: 'Textile', extension: 'textile', mimeType: 'text/plain;charset=utf-8', standalone: false }
    ]
  },
  {
    label: 'Structured XML',
    formats: [
      { id: 'docbook5', label: 'DocBook 5 XML', extension: 'xml', mimeType: 'application/docbook+xml', standalone: true },
      { id: 'tei', label: 'TEI XML', extension: 'xml', mimeType: 'application/tei+xml', standalone: true }
    ]
  }
];

export const PANDOC_EXPORT_FORMATS = PANDOC_EXPORT_FORMAT_GROUPS.flatMap(group => group.formats);

const knownExtensions = [...new Set(['md', 'markdown', ...PANDOC_EXPORT_FORMATS.map(format => format.extension)])];
const knownExtensionPattern = new RegExp(`\\.(?:${knownExtensions.join('|')})$`, 'i');

export function getPandocExportFormat(id) {
  return PANDOC_EXPORT_FORMATS.find(format => format.id === id) || null;
}

export function createPandocExportFilename(title, format) {
  if (!format || !PANDOC_EXPORT_FORMATS.some(item => item.id === format.id)) {
    throw new Error('Choose a supported export format.');
  }
  const stem = String(title || 'document')
    .normalize('NFKC')
    .replace(knownExtensionPattern, '')
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '-')
    .trim()
    .replace(/[. ]+$/g, '') || 'document';
  return `${stem}.${format.extension}`;
}

export function createPandocExportOptions(format, filename, { numberSections = false } = {}) {
  if (!format || !PANDOC_EXPORT_FORMATS.some(item => item.id === format.id)) {
    throw new Error('Choose a supported export format.');
  }
  if (!filename || typeof filename !== 'string' || /[\\/\x00-\x1f]/.test(filename)) {
    throw new Error('The export filename is invalid.');
  }
  if (!filename.toLowerCase().endsWith(`.${format.extension}`)) {
    throw new Error(`The filename must end in .${format.extension}.`);
  }
  return {
    from: 'markdown',
    to: format.id,
    'output-file': filename,
    standalone: Boolean(format.standalone),
    toc: Boolean(format.standalone),
    'toc-depth': 6,
    'number-sections': Boolean(numberSections),
    citeproc: true
  };
}
