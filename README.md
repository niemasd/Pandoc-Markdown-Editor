# Pandoc Markdown Editor

A browser-based editor for Pandoc Markdown. The project is designed for static hosting on GitHub Pages, with local browser recovery and no application server.

**Current application version:** 1.3.7  
**License:** GNU GPL v3.0 (`GPL-3.0`)

## Run locally

Requires Node.js 20 or later. The project has no third-party npm runtime or build dependencies.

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
6. The application uses relative asset paths and can be hosted at a repository subpath. Dependabot checks npm metadata and GitHub Actions weekly. There are no third-party dependencies to auto-merge.

## Current implementation status

Version 1.3.7 restores Google Docs-style automatic Markdown conversion in the Interactive editor. Typing a completed inline pattern followed by a space converts it to rich text (including emphasis, strong emphasis, strikeout, and inline code); typing a block prefix and its following space converts `#` through `######` to heading levels 1–6, as well as unordered/ordered list and blockquote prefixes. The conversion has a literal-Markdown undo checkpoint, and escaped punctuation is rendered literally when that checkpoint is restored. The top-level menu places Help last. A dedicated GitHub Actions workflow runs the Node test suite on every push to `main`.

Version 1.3.6 fixes the underlying visual-editor citation insertion path. The previous implementation relied on the deprecated `document.execCommand("insertHTML")`, which could silently fail after the citation dialog took focus while still writing the selected CSL style to frontmatter. Citation tokens are now inserted synchronously with the DOM Range API at the saved insertion point, with a fallback to the end of the editor if that point becomes detached. Before saving citation style or reference metadata, the editor verifies that every selected citation key is present in the serialized document; failed insertion now leaves metadata untouched and displays a warning. Run `npm test` and `npm run build` to validate and produce the static deployment directory. Browser testing remains deferred.

Version 1.3.5 fixes a regression that prevented Insert Citation and Update Citation from applying document changes. The Citation workspace is no longer wrapped in a native `method=dialog` form. Its explicit button click handler commits the citation before closing the modal. New citations are also covered by a regression test that verifies selected reference keys are converted to Pandoc syntax during insertion. Run `npm test` and `npm run build` to validate and produce the static deployment directory. Browser testing remains deferred.

Implemented in version 1.1.0 and updated through version 1.3.7:

- Static app shell and responsive desktop/tablet layout.
- Interactive, Source, and Side-by-Side editing modes.
- Common Markdown rendering and serialization for headings, paragraphs, emphasis, lists, block quotes, fenced code, simple pipe tables, links, and images.
- YAML frontmatter preservation and basic title/author/date editing.
- Multiple document tabs, local file open, URL open, Markdown entry, and Markdown download.
- Browser IndexedDB session recovery, configurable autosave delay, and Ctrl/Cmd+S recovery snapshots.
- Undo/redo snapshots, recovery backup export/import, and settings export/import.
- Basic search/replace, issue notices, browser spellcheck toggle, theme and typography preferences.
- **Citation workspace:** import BibTeX, search per-document references by author, title, or citation key, select references, build/edit Pandoc citation syntax, select an in-editor preview style, and optionally set a CSL URL in `csl:` metadata. Search filters as you type; Enter executes the search and focuses the first result instead of submitting/closing the dialog. Import notifications appear above the open workspace. To insert or edit a citation: select reference checkboxes and choose **Insert Citation** or **Update Citation**; a changed selection is converted into Pandoc syntax automatically. **Use selected references** previews the generated syntax. Manually edited Pandoc syntax takes precedence over the checkboxes. Double-click an existing in-text citation to edit it. Exact duplicates are skipped; conflicting citation keys are preserved under a suffixed key rather than merged. Only references detected as cited are written to the document's CSL `references` YAML metadata. Unused imports remain in the temporary local workspace while the document session is open.
- **Footnotes:** insert and click-to-edit standard Pandoc `[^id]` footnotes and `^[inline notes]`; definitions remain in Markdown source.
- **Math:** insert and edit inline and display LaTeX using `$…$`, `\(…\)`, `$$…$$`, and `\[…\]`. The Insert Math dialog normalizes already-delimited input, emits single-dollar inline math or multiline display delimiters, and avoids double wrapping. MathJax 3.2.1 is bundled locally with its CommonHTML fonts and the Physics extension; TeX is rendered in the browser without a CDN request, while the exact LaTeX source is retained for Markdown serialization.
- **Image conversion:** select external Markdown image URLs and batch-fetch them into Base64 data URLs. Duplicate URLs are fetched once. CORS-blocked, non-image, oversized, and failed responses remain unchanged and are reported.
- **CSL data catalogue:** 15 curated CSL styles and 56 locale files are bundled locally. The citation workspace offers the styles by their official titles and category. The style and locale assets are cached by the service worker for offline access.
- PWA manifest and offline application-shell caching, including citation, footnote, math, CSL, and MathJax assets. Version 1.3.7 retains network-first refresh for navigations and app resources with offline cache fallback, avoiding stale cached HTML/JS combinations during ordinary refreshes. The citation-workspace notification is mounted in the open modal top layer so it remains visible during BibTeX import.
- GitHub Actions Pages deployment, PR build verification, main-branch test execution, and Dependabot configuration.

## Known limitations and not yet implemented to the full specification

- The citation style selector is backed by a local catalogue of 15 CSL style files and 56 locale files, but the editor still does **not** bundle a CSL processing engine. In-canvas citations and bibliography entries therefore remain simplified previews, not citeproc-accurate output. A built-in style choice is saved as editor metadata; it does not automatically set Pandoc’s `csl:` field. A supplied, resolvable `csl:` file path or URL can still be recorded for Pandoc. Integrating a compatible offline citeproc runtime remains outstanding.
- BibTeX import supports common entry types and fields, but is not a complete BibTeX/BibLaTeX implementation. In particular, complex macros, cross-references, and all BibLaTeX-specific fields are not fully resolved.
- MathJax supports a much broader TeX/LaTeX feature set than the previous MathML subset, but it does not provide every external TeX package, custom macro, or arbitrary Pandoc math extension. MathJax 3.2.1 is bundled; upgrading to a later MathJax major release should be evaluated separately.
- Batch image conversion depends on the remote image server allowing browser CORS access. It is limited to 20 MB per image and 50 MB per conversion batch.
- Comprehensive Pandoc Markdown parsing/serialization and preservation of every extension/attribute combination.
- A robust structured editor engine with reliable selection mapping and full unified transactional history across every operation.
- Full syntax-highlighted source editor, structural split-view scroll mapping, and all listed keyboard shortcuts.
- Advanced table editing and complete Pandoc attributes editor.
- Sandboxed raw HTML/LaTeX preview, advanced YAML validation, full formatting controls, and comprehensive accessibility testing.
- Extensive browser/device testing and a production acceptance pass.

The Markdown parser remains intentionally smaller than Pandoc. Constructs it does not understand may be shown as source placeholders, but this is not a complete Pandoc parser. Keep original Markdown backups for important files and verify round-tripping before using this editor for critical documents.

## Architecture

The application uses native browser APIs and modular JavaScript rather than a UI framework. MathJax is a local runtime asset, while CSL styles/locales are local data files; none is fetched from a CDN at runtime. The build script copies the static source tree into `dist/`; no transpilation or npm dependency bundling is required.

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
  preview.mjs
THIRD_PARTY_NOTICES.md
src/
  app.js
  main.js
  styles.css
  project-config.js
  core/
    autoformat.js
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
  automatic-markdown.test.js
  citation-edit.test.js
  citation-layout.test.js
  citation-update-flow.test.js
  citations.test.js
  dom-insertion.test.js
  markdown-math-serialization.test.js
  math-normalization.test.js
```

## Privacy and storage

Documents and recovery data are stored in the current browser profile using IndexedDB. Temporary citation libraries are stored as part of the open document session; only cited references are embedded in the downloaded Markdown. Markdown downloads and recovery backups are created only when the user requests them. Opening a remote Markdown URL or converting remote images requires a network connection and may be restricted by the remote server's CORS policy. No analytics or telemetry is included.

## Third-party assets

See [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) for MathJax and Citation Style Language asset attribution and licenses. The CSL data files are licensed separately from the application code.

## License

This project is distributed under the terms of the GNU General Public License, version 3. See [`LICENSE`](LICENSE).
