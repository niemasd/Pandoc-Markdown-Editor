# Pandoc Markdown Editor

A browser-based editor for Pandoc Markdown. The project is designed for static hosting on GitHub Pages, with local browser recovery and no application server.

**Current application version:** 1.0.0 (initial implementation milestone)  
**License:** GNU GPL v3.0 (`GPL-3.0`)

## Run locally

Requires Node.js 20 or later. The project currently has no third-party npm runtime or build dependencies.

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

This is the first runnable implementation milestone, not yet full completion of the approved product specification.

Implemented in this milestone:

- Static app shell and responsive desktop/tablet layout.
- Interactive, Source, and Side-by-Side editing modes.
- Common Markdown rendering and serialization for headings, paragraphs, emphasis, lists, block quotes, fenced code, simple pipe tables, links, and images.
- YAML frontmatter preservation and basic title/author/date editing.
- Multiple document tabs, local file open, URL open, Markdown entry, and Markdown download.
- Browser IndexedDB session recovery, configurable autosave delay, and Ctrl/Cmd+S recovery snapshots.
- Undo/redo snapshots, recovery backup export/import, settings export/import.
- Basic search/replace, issue notices, browser spellcheck toggle, theme and typography preferences.
- PWA manifest and offline application-shell caching.
- GitHub Actions Pages deployment, PR build verification, and Dependabot configuration.

Not yet implemented to the full specification:

- Comprehensive Pandoc Markdown parsing/serialization and full preservation of every extension/attribute combination.
- A structured editor engine with robust selection mapping, collaborative-grade transactions, and full unified editing history across every operation.
- Full syntax-highlighted source editor, structural split-view scroll mapping, and all listed keyboard shortcuts.
- Full citations/CSL workspace, bibliography import, footnote UI, math rendering, advanced table editing, and Pandoc attributes editor.
- Full image import-resolution and batch Base64 conversion workflows.
- Advanced source HTML/LaTeX sandbox preview, advanced YAML validation, rich formatting controls, and comprehensive accessibility testing.
- Extensive browser/device testing and a production acceptance pass.

The initial Markdown parser is intentionally small. Constructs it does not understand are shown as source placeholders in common cases, but it is not a complete Pandoc parser. Keep original Markdown backups for important files and verify round-tripping before using this milestone for critical documents.

## Architecture

The initial build uses native browser APIs and modular JavaScript modules rather than a UI framework or runtime dependency bundle. This minimizes external code, keeps the deployed app self-contained, and simplifies offline operation. The build script copies the static source tree into `dist/`; no transpilation or bundling is currently required.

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
  core/
    backup.js
    history.js
    markdown.js
    metadata.js
    settings.js
    storage.js
    utils.js
```

## Privacy and storage

Documents and recovery data are stored in the current browser profile using IndexedDB. Markdown downloads and recovery backups are created only when the user requests them. Opening a remote Markdown URL requires a network connection and may be restricted by the remote server's CORS policy. No analytics or telemetry is included.

## License

This project is distributed under the terms of the GNU General Public License, version 3. See [`LICENSE`](LICENSE).
