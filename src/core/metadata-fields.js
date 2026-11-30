/**
 * Curated metadata/template-variable catalogue based on the Pandoc User's Guide.
 * Pandoc metadata is intentionally open-ended; the Metadata editor also exposes
 * custom root-level YAML fields so user templates and filters remain supported.
 */
const fieldGroups = [
  {
    title: 'Document information',
    description: 'Core bibliographic metadata and document-language settings.',
    open: true,
    fields: [
      'title', 'subtitle', 'author', 'date', 'abstract', 'abstract-title',
      'keywords', 'subject', 'description', 'category', 'lang', 'dir',
      'pagetitle', 'title-meta', 'author-meta', 'date-meta'
    ]
  },
  {
    title: 'EPUB publication metadata',
    description: 'Dublin Core, accessibility, and Apple Books metadata used by EPUB output.',
    fields: [
      'identifier', 'creator', 'contributor', 'publisher', 'rights', 'type', 'format',
      'relation', 'coverage', 'belongs-to-collection', 'group-position', 'cover-image',
      'css', 'stylesheet', 'page-progression-direction', 'accessModes',
      'accessModeSufficient', 'accessibilityHazards', 'accessibilityFeatures',
      'accessibilitySummary', 'ibooks', 'language'
    ]
  },
  {
    title: 'Citations and bibliographies',
    description: 'Bibliography sources and citeproc-related options.',
    fields: [
      'bibliography', 'csl', 'citation-abbreviations', 'reference-section-title',
      'nocite', 'link-citations', 'link-bibliography', 'suppress-bibliography',
      'natbib', 'biblatex', 'biblio-style', 'biblio-title', 'biblatexoptions',
      'natbiboptions'
    ]
  },
  {
    title: 'HTML output',
    description: 'HTML document appearance and page styling.',
    fields: [
      'document-css', 'mainfont', 'fontsize', 'fontcolor', 'fontcolordark',
      'linkcolor', 'linkcolordark', 'quotebordercolor', 'quotebordercolordark',
      'quotecolor', 'quotecolordark', 'monofont', 'monobackgroundcolor',
      'monobackgroundcolordark', 'linestretch', 'maxwidth', 'backgroundcolor',
      'backgroundcolordark', 'margin-left', 'margin-right', 'margin-top',
      'margin-bottom'
    ]
  },
  {
    title: 'LaTeX and PDF output',
    description: 'Document class, page layout, fonts, links, tables of contents, and PDF standards.',
    fields: [
      'block-headings', 'classoption', 'documentclass', 'geometry', 'shorthands',
      'hyperrefoptions', 'indent', 'pagestyle', 'papersize', 'secnumdepth',
      'numbersections', 'beamerarticle', 'handout', 'csquotes', 'csquotesoptions',
      'babeloptions', 'fontenc', 'fontfamily', 'fontfamilyoptions', 'mainfontoptions',
      'sansfontoptions', 'monofontoptions', 'mathfontoptions', 'CJKmainfont',
      'CJKsansfont', 'CJKmonofont', 'CJKoptions', 'luatexjapresetoptions',
      'mainfontfallback', 'sansfontfallback', 'monofontfallback', 'babelfonts',
      'microtypeoptions', 'colorlinks', 'boxlinks', 'filecolor', 'citecolor',
      'urlcolor', 'toccolor', 'links-as-notes', 'urlstyle', 'lof', 'lot', 'toc',
      'toc-depth', 'thanks', 'pdf-trailer-id', 'pdfstandard'
    ]
  },
  {
    title: 'Slides and presentations',
    description: 'Beamer, reveal.js, and other slide-presentation settings.',
    fields: [
      'aspectratio', 'beameroption', 'institute', 'logo', 'logooptions',
      'navigation', 'section-titles', 'theme', 'colortheme', 'fonttheme',
      'innertheme', 'outertheme', 'themeoptions', 'colorthemeoptions',
      'fontthemeoptions', 'innerthemeoptions', 'outerthemeoptions', 'titlegraphic',
      'titlegraphicoptions', 'shorttitle', 'shortsubtitle', 'shortauthor',
      'shortinstitute', 'shortdate', 'revealjs-url', 's5-url', 'slidy-url',
      'slideous-url', 'highlightjs-theme'
    ]
  },
  {
    title: 'ConTeXt, Typst, and other PDF writers',
    description: 'Writer-specific layout, pagination, typography, and output options.',
    fields: [
      'headertext', 'footertext', 'indenting', 'interlinespace', 'layout',
      'contrastcolor', 'linkstyle', 'pagenumbering', 'pdfa', 'pdfaiccprofile',
      'pdfaintent', 'whitespace', 'includesource', 'template', 'margin',
      'section-numbering', 'page-numbering', 'columns', 'codefont',
      'csl-entry-spacing', 'csl-hanging-indent', 'header-html', 'footer-html',
      'adjusting', 'footer', 'header', 'section', 'version', 'filename',
      'lineheight', 'pointsize'
    ]
  },
  {
    title: 'Document includes and template variables',
    description: 'HTML or LaTeX snippets and variables populated by Pandoc during conversion.',
    fields: [
      'header-includes', 'include-before', 'include-after', 'body', 'meta-json',
      'sourcefile', 'outputfile', 'pdf-engine', 'curdir', 'pandoc-version',
      'toc-title'
    ]
  }
];

const seenMetadataKeys = new Set();
export const PANDOC_METADATA_FIELD_GROUPS = fieldGroups.map(group => ({
  ...group,
  fields: group.fields.filter(key => {
    if (seenMetadataKeys.has(key)) return false;
    seenMetadataKeys.add(key);
    return true;
  })
}));

export const PANDOC_METADATA_KEYS = new Set(
  PANDOC_METADATA_FIELD_GROUPS.flatMap(group => group.fields)
);
