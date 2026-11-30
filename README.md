# Pandoc Markdown Editor

A browser-based editor for Pandoc Markdown. The project is designed for static hosting on GitHub Pages, with local browser recovery and no application server.

**Current application version:** 1.4.2  
**License:** GNU GPL v3.0 (`GPL-3.0`)

## Run locally

Requires Node.js 20 or later. `npm ci` installs the pinned `pandoc-wasm` browser runtime and its WASI shim, then prepares static browser assets under the ignored `vendor/pandoc/` directory. The runtime is served from the same origin as the editor; document contents are converted locally in the browser.

```bash
npm ci
npm run dev
```

Open the local URL printed by the development server. To build and preview the static site:

```bash
npm run build
npm run preview
```

The production-ready static files are written to `dist/`. Run `npm test` to execute the Node.js regression suite.

## GitHub Pages deployment

1. Create a GitHub repository and push this project to its `main` branch.
2. In repository **Settings → Pages**, select **GitHub Actions** as the build and deployment source.
3. The workflow in `.github/workflows/deploy.yml` builds and deploys the app on pushes to `main`. It can also be run manually.
4. `.github/workflows/test.yml` runs `npm test` on every push to `main` and can be run manually.
5. Pull requests receive a build verification workflow.
6. The application uses relative asset paths and can be hosted at a repository subpath. Dependabot checks npm metadata and GitHub Actions weekly; dependency auto-merge is not enabled.

## Current implementation status

Version 1.4.2 removes the remaining Enter Markdown welcome-screen dialog and its associated code. To enter Markdown, create a new document and paste or type the source in Source or Side-by-Side view. Version 1.4.1 removed automatic Markdown interception from Interactive editing. Users who want to type Markdown syntax should use Source or Side-by-Side view; Interactive remains a WYSIWYG surface with toolbar-driven formatting. The automatic parsing preference, event handlers, caret-rewrite helpers, and conversion-only undo checkpoints have been removed. Ordinary document Undo/Redo remains available and starts a fresh typing group after each undo/redo action. The formatting dropdown synchronizes with the caret and resets to Paragraph after Enter leaves a heading. The left Metadata panel includes Subtitle; Metadata and Outline are independently collapsible; and **Edit → Metadata** exposes common fields in sidebar order, grouped Pandoc metadata/template variables, and arbitrary custom YAML fields. Nested YAML values and block scalars are preserved. **File → Export Document** runs the pinned Pandoc WebAssembly runtime locally and offers TXT, DOCX, HTML, RTF, ODT, EPUB, PPTX, LaTeX, Typst, AsciiDoc, reStructuredText, Org, MediaWiki, Textile, DocBook 5, and TEI exports. Pandoc's built-in citeproc is enabled during export so embedded CSL references can be formatted in the output. PDF is intentionally not offered because the WASM runtime cannot run external PDF engines. Neither the File menu nor the welcome screen includes an Enter Markdown command or dialog. Help remains last, and the GitHub Actions test workflow runs on every push to `main`.

Version 1.3.6 fixes the underlying visual-editor citation insertion path. The previous implementation relied on the deprecated `document.execCommand("insertHTML")`, which could silently fail after the citation dialog took focus while still writing the selected CSL style to frontmatter. Citation tokens are now inserted synchronously with the DOM Range API at the saved insertion point, with a fallback to the end of the editor if that point becomes detached. Before saving citation style or reference metadata, the editor verifies that every selected citation key is present in the serialized document; failed insertion now leaves metadata untouched and displays a warning. Run `npm test` and `npm run build` to validate and produce the static deployment directory. Browser testing remains deferred.

Version 1.3.5 fixes a regression that prevented Insert Citation and Update Citation from applying document changes. The Citation workspace is no longer wrapped in a native `method=dialog` form. Its explicit button click handler commits the citation before closing the modal. New citations are also covered by a regression test that verifies selected reference keys are converted to Pandoc syntax during insertion. Run `npm test` and `npm run build` to validate and produce the static deployment directory. Browser testing remains deferred.

Implemented in version 1.1.0 and updated through version 1.4.2:

- Static app shell and responsive desktop/tablet layout.
- Interactive, Source, and Side-by-Side editing modes.
- Common Markdown rendering and serialization for headings, paragraphs, emphasis, lists, block quotes, fenced code, simple pipe tables, links, and images.
- YAML frontmatter preservation and sidebar editing for title, subtitle, author, and date; structured Edit → Metadata dialog for curated Pandoc writer metadata and custom fields.
- Multiple document tabs, local file open, URL open, Markdown entry through Source or Side-by-Side after creating a new document, Markdown download, and **File → Export Document** using local Pandoc WebAssembly. The export catalogue starts with plain text (TXT), DOCX, HTML, and RTF; also includes ODT, EPUB, PPTX, LaTeX, Typst, AsciiDoc, reStructuredText, Org, MediaWiki, Textile, DocBook 5, and TEI. PDF is excluded.
- Browser IndexedDB session recovery, configurable autosave delay, and Ctrl/Cmd+S recovery snapshots.
- Undo/redo snapshots, recovery backup export/import, and settings export/import.
- Basic search/replace, issue notices, browser spellcheck toggle, theme and typography preferences.
- Independently collapsible Metadata and Outline sidebar accordions. The Metadata sidebar presents Title, Subtitle, Author, and Date; **Edit → Metadata** exposes the curated Pandoc metadata/template-variable catalog in grouped sections plus arbitrary custom root-level YAML fields. The advanced YAML editor remains the unrestricted escape hatch for YAML constructs or writer variables not represented by a dedicated field.
- **Citation workspace:** import BibTeX, search per-document references by author, title, or citation key, select references, build/edit Pandoc citation syntax, select an in-editor preview style, and optionally set a CSL URL in `csl:` metadata. Search filters as you type; Enter executes the search and focuses the first result instead of submitting/closing the dialog. Import notifications appear above the open workspace. To insert or edit a citation: select reference checkboxes and choose **Insert Citation** or **Update Citation**; a changed selection is converted into Pandoc syntax automatically. **Use selected references** previews the generated syntax. Manually edited Pandoc syntax takes precedence over the checkboxes. Double-click an existing in-text citation to edit it. Exact duplicates are skipped; conflicting citation keys are preserved under a suffixed key rather than merged. Only references detected as cited are written to the document's CSL `references` YAML metadata. Unused imports remain in the temporary local workspace while the document session is open.
- **Footnotes:** insert and click-to-edit standard Pandoc `[^id]` footnotes and `^[inline notes]`; definitions remain in Markdown source.
- **Math:** insert and edit inline and display LaTeX using `$…$`, `\(…\)`, `$$…$$`, and `\[…\]`. The Insert Math dialog normalizes already-delimited input, emits single-dollar inline math or multiline display delimiters, and avoids double wrapping. MathJax 3.2.1 is bundled locally with its CommonHTML fonts and the Physics extension; TeX is rendered in the browser without a CDN request, while the exact LaTeX source is retained for Markdown serialization.
- **Image conversion:** select external Markdown image URLs and batch-fetch them into Base64 data URLs. Duplicate URLs are fetched once. CORS-blocked, non-image, oversized, and failed responses remain unchanged and are reported.
- **CSL data catalogue:** 15 curated CSL styles and 56 locale files are bundled locally. The citation workspace offers the styles by their official titles and category. The style and locale assets are cached by the service worker for offline access.
- PWA manifest and offline application-shell caching, including citation, footnote, math, CSL, and MathJax assets. Version 1.4.2 uses network-first refresh for navigations and app resources with offline cache fallback. The Pandoc WASM JavaScript, WASI shim, and binary are same-origin assets; the service worker caches them after first use. An initial export requires the runtime to be available online or already cached.
- GitHub Actions Pages deployment, PR build verification, main-branch test execution, and Dependabot configuration.

## Known limitations and not yet implemented to the full specification

- The in-canvas citation and bibliography decorations remain simplified previews, not citeproc-accurate output. Document exports now use Pandoc WASM's built-in citeproc with the document's embedded CSL `references` metadata. The editor's preview-style selector is still approximate, and choosing a built-in preview style does not automatically set Pandoc's `csl:` field; a supplied, resolvable `csl:` file path or URL can be recorded for export. Style-accurate in-canvas rendering remains outstanding.
- BibTeX import supports common entry types and fields, but is not a complete BibTeX/BibLaTeX implementation. In particular, complex macros, cross-references, and all BibLaTeX-specific fields are not fully resolved.
- MathJax supports a much broader TeX/LaTeX feature set than the previous MathML subset, but it does not provide every external TeX package, custom macro, or arbitrary Pandoc math extension. MathJax 3.2.1 is bundled; upgrading to a later MathJax major release should be evaluated separately.
- Batch image conversion depends on the remote image server allowing browser CORS access. It is limited to 20 MB per image and 50 MB per conversion batch.
- PDF export is not supported in the browser runtime. Pandoc WASM cannot launch external PDF engines, fetch HTTP(S) resources, or run external system commands. Images, bibliography files, templates, and other local dependencies must be explicitly supplied to Pandoc. The current export dialog passes document Markdown and frontmatter but does not yet offer a separate resource-file picker.
- Comprehensive Pandoc Markdown parsing/serialization and preservation of every extension/attribute combination.
- A robust structured editor engine with reliable selection mapping and full unified transactional history across every operation.
- Full syntax-highlighted source editor, structural split-view scroll mapping, and all listed keyboard shortcuts.
- Advanced table editing and complete Pandoc attributes editor.
- Sandboxed raw HTML/LaTeX preview, advanced YAML validation, full formatting controls, and comprehensive accessibility testing.
- Extensive browser/device testing and a production acceptance pass.

The Markdown parser remains intentionally smaller than Pandoc. Constructs it does not understand may be shown as source placeholders, but this is not a complete Pandoc parser. Keep original Markdown backups for important files and verify round-tripping before using this editor for critical documents.

## Architecture

The application uses native browser APIs and modular JavaScript rather than a UI framework. MathJax and CSL data are local runtime assets. The only npm runtime dependency is the pinned `pandoc-wasm` package, which supplies the official Pandoc 3.9 WebAssembly binary and uses `@bjorn3/browser_wasi_shim` to provide the WASI environment. `npm ci` prepares browser-compatible files under the ignored `vendor/pandoc/` directory; the build copies those files into `dist/vendor/pandoc/`. No document content is sent to a conversion service.

Key directories:

```text
.github/
  dependabot.yml
  workflows/
    deploy.yml
    verify.yml
    test.yml
public/
  icon.svg
  manifest.webmanifest
  csl/
    catalog.json
    styles/ (15 CSL files)
    locales/ (56 locale files)
  vendor/mathjax/ (local MathJax 3.2.1 runtime, Physics extension, fonts)
  service-worker.js
scripts/
  build.mjs
  dev.mjs
  prepare-pandoc-wasm.mjs
  preview.mjs
THIRD_PARTY_NOTICES.md
src/
  app.js
  main.js
  styles.css
  project-config.js
  core/
    editor-format.js
    export-formats.js
    pandoc-export.js
    metadata-fields.js
    csl-catalog.js
    backup.js
    citations.js
    citation-edit.js
    dom-insertion.js
    footnotes.js
    history.js
    markdown.js
    math.js
    metadata.js
    settings.js
    storage.js
    utils.js
tests/
  interactive-editing-policy.test.js
  history.test.js
  citation-edit.test.js
  citation-layout.test.js
  citation-update-flow.test.js
  citations.test.js
  dom-insertion.test.js
  markdown-math-serialization.test.js
  math-normalization.test.js
  export-formats.test.js
```

## Privacy and storage

Documents and recovery data are stored in the current browser profile using IndexedDB. Temporary citation libraries are stored as part of the open document session; only cited references are embedded in downloaded Markdown and passed to Pandoc when present in frontmatter. Pandoc export executes inside the browser using the same-origin WebAssembly runtime; document text is not uploaded to a server. The WASM sandbox cannot fetch external URLs, so externally linked images and other remote/local resource dependencies are not automatically fetched for export. The first export loads the runtime; after that, the service worker can cache it for offline conversion. Opening a remote Markdown URL or converting remote images requires a network connection and may be restricted by the remote server's CORS policy. No analytics or telemetry is included.

## Third-party assets

See [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) for MathJax, Citation Style Language, Pandoc WebAssembly, and WASI shim attribution and license information. The CSL data files and Pandoc/WASI runtime are licensed separately from the application code.

## License

This project is distributed under the terms of the GNU General Public License, version 3. See [`LICENSE`](LICENSE).
