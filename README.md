# Pandoc Markdown Editor

A browser-based editor for Pandoc Markdown. The project is designed for static hosting on GitHub Pages, with local browser recovery and no application server.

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

## Versioning

`package.json` is the single source of truth for the application version. The header and About dialog read it directly, and the service worker derives its cache name from it. `package-lock.json` mirrors npm's required root-package metadata; use `npm version patch --no-git-tag-version` (or `minor`/`major`) to increment the version and update both npm files together. No app-code or service-worker version edits are needed.

## Architecture

The application uses native browser APIs and modular JavaScript rather than a UI framework. MathJax and a curated citation-style catalogue are bundled locally. The only npm runtime dependency is the pinned `pandoc-wasm` package, which supplies the official Pandoc 3.9 WebAssembly binary and uses `@bjorn3/browser_wasi_shim` to provide the WASI environment. `npm ci` prepares browser-compatible files under the ignored `vendor/pandoc/` directory; the build copies those files into `dist/vendor/pandoc/`. No document content is sent to a conversion service.

## Privacy and storage

Documents and recovery data are stored in the current browser profile using IndexedDB. Temporary citation libraries are stored as part of the open document session; only cited references are embedded in downloaded Markdown and passed to Pandoc when present in frontmatter. Pandoc export executes inside the browser using the same-origin WebAssembly runtime; document text is not uploaded to a server. The WASM sandbox cannot fetch external URLs, so externally linked images and other remote/local resource dependencies are not automatically fetched for export. The first export loads the runtime; after that, the service worker can cache it for offline conversion. Opening a remote Markdown URL or converting remote images requires a network connection and may be restricted by the remote server's CORS policy. No analytics or telemetry is included.

## Third-party assets

See [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) for MathJax, Pandoc WebAssembly, and WASI shim attribution and license information. The citation-style catalogue contains preview metadata, not bundled CSL style or locale files.

## License

This project is distributed under the terms of the GNU General Public License, version 3. See [`LICENSE`](LICENSE).

## 1.4.4 changes

- Standalone document exports include a hierarchical table of contents with linked, unique heading anchors.
- Nested ordered and unordered lists are preserved between Source and Interactive modes. Tab indents list items, while Shift+Tab outdents them; Tab behavior outside Markdown list items is unchanged.

## 1.4.5 changes

- Pandoc Metadata includes a document-level option to number section headings in the Interactive view and supported Pandoc exports. Heading Markdown itself remains unchanged; the editor-only preference is stored in document metadata and omitted from exported document metadata.
- The Edit menu labels the metadata editor **Pandoc Metadata**.

## 1.4.7 changes

- Removed unused CSL style and locale assets, obsolete Markdown autoformat helpers, and preferences with no active behavior.
- Completed the service-worker precache for app modules, corrected recovery-backup version metadata, and streamlined the build and preview scripts.

## 1.4.6 changes

- The Pandoc Metadata editor displays the Title, Subtitle, Author, and Date scalar fields without YAML quotation marks, and safely re-encodes them when saved. Structured YAML values such as author lists remain intact.
