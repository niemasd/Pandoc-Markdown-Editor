# Pandoc Markdown Editor

A browser-based editor for Pandoc Markdown. The project is designed for static hosting on GitHub Pages, with local browser recovery and no application server.

**Current application version:** 1.1.0  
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

The production-ready static files are written to `dist/`.

## GitHub Pages deployment

1. Create a GitHub repository and push this project to its `main` branch.
2. In repository **Settings → Pages**, select **GitHub Actions** as the build and deployment source.
3. The workflow in `.github/workflows/deploy.yml` builds and deploys the app on pushes to `main`. It can also be run manually.
4. The application uses relative asset paths and can be hosted at a repository subpath.

Pull requests receive a build verification workflow. Dependabot checks npm metadata and GitHub Actions weekly. There are no third-party dependencies to auto-merge.

## Current implementation status

Implemented in version 1.1.0:

- Static app shell and responsive desktop/tablet layout.
- Interactive, Source, and Side-by-Side editing modes.
- Common Markdown rendering and serialization for headings, paragraphs, emphasis, lists, block quotes, fenced code, simple pipe tables, links, and images.
- YAML frontmatter preservation and basic title/author/date editing.
- Multiple document tabs, local file open, URL open, Markdown entry, and Markdown download.
- Browser IndexedDB session recovery, configurable autosave delay, and Ctrl/Cmd+S recovery snapshots.
- Undo/redo snapshots, recovery backup export/import, and settings export/import.
- Basic search/replace, issue notices, browser spellcheck toggle, theme and typography preferences.
- **Citation workspace:** import BibTeX, search per-document references, construct/edit Pandoc citation syntax, select an in-editor preview style, and optionally set a CSL URL in `csl:` metadata. Exact duplicates are skipped; conflicting citation keys are preserved under a suffixed key rather than merged. Only references detected as cited are written to the document's CSL `references` YAML metadata. Unused imports remain in the temporary local workspace while the document session is open.
- **Footnotes:** insert and click-to-edit standard Pandoc `[^id]` footnotes and `^[inline notes]`; definitions remain in Markdown source.
- **Math:** insert and edit inline and display LaTeX using `$…$`, `\(…\)`, `$$…$$`, and `\[…\]`. The editor renders a dependency-free MathML preview for a common subset of LaTeX while preserving the original LaTeX source.
- **Image conversion:** select external Markdown image URLs and batch-fetch them into Base64 data URLs. Duplicate URLs are fetched once. CORS-blocked, non-image, oversized, and failed responses remain unchanged and are reported.
- PWA manifest and offline application-shell caching, including the new citation, footnote, and math modules.
- GitHub Actions Pages deployment, PR build verification, and Dependabot configuration.

## Known limitations and not yet implemented to the full specification

- The citation style selector is an **approximate editor preview**, not a complete CSL processor. The app records a supplied `csl:` URL for Pandoc, but does not currently bundle the full CSL style repository or render every style exactly in-browser.
- BibTeX import supports common entry types and fields, but is not a complete BibTeX/BibLaTeX implementation. In particular, complex macros, cross-references, and all BibLaTeX-specific fields are not fully resolved.
- Math preview supports common LaTeX structures and commands, not the full TeX language or every math environment/package macro. The raw LaTeX source is preserved so it can be processed by Pandoc even when the visual preview is incomplete.
- Batch image conversion depends on the remote image server allowing browser CORS access. It is limited to 20 MB per image and 50 MB per conversion batch.
- Comprehensive Pandoc Markdown parsing/serialization and preservation of every extension/attribute combination.
- A robust structured editor engine with reliable selection mapping and full unified transactional history across every operation.
- Full syntax-highlighted source editor, structural split-view scroll mapping, and all listed keyboard shortcuts.
- Advanced table editing and complete Pandoc attributes editor.
- Sandboxed raw HTML/LaTeX preview, advanced YAML validation, full formatting controls, and comprehensive accessibility testing.
- Extensive browser/device testing and a production acceptance pass.

The Markdown parser remains intentionally smaller than Pandoc. Constructs it does not understand may be shown as source placeholders, but this is not a complete Pandoc parser. Keep original Markdown backups for important files and verify round-tripping before using this editor for critical documents.

## Architecture

The application uses native browser APIs and modular JavaScript rather than a UI framework or third-party runtime bundle. This keeps the deployed app self-contained and supports offline operation. The build script copies the static source tree into `dist/`; no transpilation or bundling is required.

Key directories:

```text
.github/
  dependabot.yml
  workflows/
public/
  icon.svg
  manifest.webmanifest
  service-worker.js
scripts/
  build.mjs
  dev.mjs
  preview.mjs
src/
  app.js
  main.js
  styles.css
  project-config.js
  core/
    backup.js
    citations.js
    footnotes.js
    history.js
    markdown.js
    math.js
    metadata.js
    settings.js
    storage.js
    utils.js
```

## Privacy and storage

Documents and recovery data are stored in the current browser profile using IndexedDB. Temporary citation libraries are stored as part of the open document session; only cited references are embedded in the downloaded Markdown. Markdown downloads and recovery backups are created only when the user requests them. Opening a remote Markdown URL or converting remote images requires a network connection and may be restricted by the remote server's CORS policy. No analytics or telemetry is included.

## License

This project is distributed under the terms of the GNU General Public License, version 3. See [`LICENSE`](LICENSE).
