# Pandoc Markdown Editor — Project Context and Handoff

> **Purpose:** This document carries the product decisions and implementation context into a future ChatGPT conversation. Read it before proposing changes or editing the code.
>
> **Application version:** 1.4.2 (Interactive Markdown interception removed by user decision; Enter Markdown welcome-screen action/dialog removed; Source/Split are the Markdown typing workflows; standard undo/redo grouping simplified after undo/redo; formatting-dropdown selection synchronization; Subtitle and collapsible Metadata/Outline accordions; structured Pandoc metadata editor; local Pandoc WASM export dialog and curated formats; redundant File → Enter Markdown command removed; Help menu ordering; push-to-main test workflow; citation and math reliability fixes; CSL processor still outstanding; not feature-complete)
> **Specification status:** The product specification was reviewed and approved by the user before implementation.
> **Hosting target:** GitHub Pages, static site, no backend.
> **License:** GNU General Public License v3.0 (`GPL-3.0`).

## Instructions for a future assistant

1. Treat this file as the durable handoff from the original design conversation. The user may have deleted that conversation, so do not assume earlier chat messages are available.
2. Inspect the current repository and README before changing anything. The code in this repository is the implementation source of truth; this document captures the intended product behavior.
3. Distinguish carefully between **approved requirements** and **implemented features**. Many features in the approved specification are not yet implemented in the initial milestone.
4. Preserve existing user decisions. Do not reopen settled product questions without a concrete conflict, technical limitation, or consequential ambiguity.
5. The user delegated implementation-level architecture choices (directory structure, libraries, editor framework, build tooling) to the developer. Make those choices based on maintainability, Pandoc fidelity, data preservation, offline operation, browser compatibility, and the current codebase. Explain significant trade-offs.
6. Do not claim that the application is feature-complete or production-ready. The first runnable milestone is a foundation, not the complete approved product.
7. Make changes in the current project, keep the README and this context file accurate, and provide updated source/build archives or precise file changes as appropriate.
8. If the user asks for a new feature, integrate it consistently with the product requirements below. For a major or destructive behavior change, explain the implications and obtain the user's decision before changing the agreed behavior.

## 1. Product vision and goals

Build a browser-based, desktop-class WYSIWYG editor for **Pandoc Markdown**, with raw-source editing, synchronized split view, robust document preservation, and strong tablet support.

The application should provide a high-quality editing experience while remaining:

- Static and deployable to GitHub Pages, with no application backend.
- Offline-capable as an installable Progressive Web App.
- Local-first: user documents, editing history, settings, and citation workspace data stay in the browser unless explicitly exported or downloaded.
- Extensible, maintainable, and capable of broad Pandoc Markdown support.
- Open-source under GPL-3.0.

The serialized Markdown document is the authoritative document format. The editor may use a richer in-memory document model, but it must serialize to Pandoc Markdown without silently losing or changing meaning.

## 2. Non-negotiable product principles

- **Pandoc Markdown only.** No CommonMark/GFM format selector.
- **Preserve content.** Unsupported constructs must not be silently discarded, rewritten incorrectly, or flattened into semantically different content.
- **Readable serialization.** Byte-for-byte source preservation is not required; semantic equivalence and preservation of unknown constructs are required. Output should be clean, readable Pandoc Markdown.
- **One document state.** WYSIWYG, Source, and Side-by-Side views operate on the same document and history.
- **No data-loss surprises.** Recovery/storage errors must be surfaced. Destructive actions require clear confirmation.
- **No backend, telemetry, tracking, or analytics.** Network access is limited to user-requested resources and app updates.
- **Offline core.** Editing, local recovery, serialization, and downloads must work offline after the app is initially loaded/installed.
- **Do not overstate compatibility.** Unsupported or partially supported content must be identified.

## 3. Identity, version, and license

- Application name: **Pandoc Markdown Editor**.
- Initial version: **1.0.0**; feature milestones: **1.1.0** and **1.2.0**.
- Version scheme: Semantic Versioning (MAJOR.MINOR.PATCH).
- License: GNU GPL v3.0, SPDX identifier `GPL-3.0` (not `GPL-3.0-or-later`).
- Root `LICENSE` should contain the standard GPL-3.0 text from GitHub's license chooser, verbatim, without personalized copyright-holder text.
- About page (Help → About) should show the app name/version, description, supported Markdown format, version information, repository link, license link, and README/documentation link.
- Repository-specific URLs should be centrally configurable once the GitHub repository exists. Use relative URLs where appropriate. Current configuration file: `src/project-config.js`.
- The GitHub repository had not yet been created at the time of this handoff.

## 4. Editing modes and editing behavior

The View menu provides:

1. **Interactive** — WYSIWYG editing.
2. **Source** — raw Pandoc Markdown source editor.
3. **Side-by-Side** — both editors visible, both editable, synchronized.

Switching modes must not lose content. All views use the same underlying document state and unified per-document undo/redo history.

Side-by-Side scroll synchronization should map document structure/content positions, not simply scrollbar percentages. Provide a toggle to disable synchronization.

### Source editor requirements

- Pandoc Markdown syntax highlighting.
- YAML frontmatter highlighting.
- Line numbers, auto-indent, bracket matching.
- Find and replace.
- Preserve unknown or unsupported Markdown syntax.
- Future IDE-like features such as folding/autocomplete are optional extensions, not initial requirements.

### Undo/redo

- Unified across WYSIWYG, Source, metadata, citations, images, and other document operations.
- Typing changes should coalesce into ordinary undo groups; explicit operations such as metadata edits and batch image conversion should remain distinct history entries.
- Undo/redo should restore document snapshots consistently; a new edit after undo/redo begins a fresh typing group and clears the redo branch.
- Interactive no longer intercepts or automatically converts typed Markdown syntax.
- Recovery persistence includes per-document undo/redo history.

## 5. Documents, tabs, open, close, and download

### Multiple documents

- Multiple independent documents in tabs.
- Each document has its own content, metadata, view/editing state, history, and recovery state.
- Opening a file or URL creates a new tab and must not overwrite an existing tab. To enter Markdown manually, create a new document and type or paste the Markdown in Source or Side-by-Side view; there is no separate Markdown-entry dialog.
- After import, the editor treats the content as a local editing session. It does not track or refresh the source file/URL and does not write back to it.

### Tab labels

Priority: Pandoc `title` metadata; otherwise source filename; otherwise `Untitled`. Update the label when title metadata changes.

### New-document welcome screen

When there are no restored/open documents, show New Document, Open File, and Open URL. Do not show an Enter Markdown action or dialog.

A new document has empty content, no YAML frontmatter, temporary title `Untitled`, and default download filename `untitled.md`.

### Closing

Closing a document explicitly removes its session-specific recovery and temporary citation workspace data after the appropriate confirmation.

If a document has edits since its last Markdown download, show:

- Download Markdown and Close
- Close Without Downloading
- Cancel

Closing without download deletes that document's session/recovery data. Other tabs are unaffected.

### File behavior

- File → Download Markdown downloads a `.md` file. It does not write to the original file.
- **File → Export Document** opens a format and filename picker and converts the current document using the local Pandoc WebAssembly runtime. The browser handles the resulting download; the app cannot force a Save As prompt instead of the browser's normal download behavior.
- Required export formats, in this order: plain text (TXT), DOCX, standalone HTML, and RTF. Additional choices: ODT and EPUB for general documents/ebooks, and PPTX for presentation-shaped documents. The catalogue also includes LaTeX source, Typst source, AsciiDoc, reStructuredText, Org, MediaWiki, Textile, DocBook 5, and TEI.
- **PDF is intentionally excluded.** The WebAssembly sandbox cannot launch the external LaTeX, ConTeXt, Typst, or other executables required to produce a PDF.
- The pinned browser runtime is installed with `npm ci`, copied into `vendor/pandoc/` during install/build, and loaded lazily at the first export. The service worker can cache the same-origin JavaScript, WASI shim, and WASM binary after their first successful fetch. An initial export therefore needs network access unless these assets are already cached. Conversion runs on-device; document contents are not sent to a conversion service.
- The WASM sandbox cannot fetch HTTP(S) URLs or run external commands. Files needed by a conversion (for example images, templates, CSL files, or bibliographies not included in frontmatter) must be explicitly supplied to Pandoc. The current export dialog sends Markdown and its frontmatter only; it does not yet offer a resource-file picker. Pandoc's built-in citeproc is enabled for exports and can use CSL references embedded in frontmatter, but the dialog does not yet attach external bibliography or CSL files.
- Filename uses a safe version of Pandoc `title`, otherwise `untitled.md` for Markdown download. Export filenames use the selected format's extension.
- Ctrl+Shift+S (Cmd+Shift+S on macOS) downloads Markdown.
- Ctrl+S (Cmd+S on macOS) forces an immediate IndexedDB recovery snapshot; it is **not** a Markdown download.
- Status indicators distinguish browser recovery saved from Markdown downloaded.
- A tab indicates changes since its last download.
- Drag/drop Markdown opens a new document tab.
- Drag/drop image embeds it as Base64 at the drop position.
- Unsupported file types show a clear message.

## 6. Pandoc Markdown, metadata, extensions, and preservation

- Support the broad Pandoc Markdown feature set where reasonably feasible.
- Use Pandoc's default extension set initially.
- Advanced → Markdown Extensions allows individual extensions to be enabled/disabled.
- Store app-specific settings that can be serialized in document YAML under the `markdown_editor_` namespace; keep these separate from standard Pandoc metadata.
- Preserve unknown metadata fields and unsupported syntax.
- If an extension is disabled or unsupported, preserve its syntax.

### YAML metadata

- Left sidebar: common metadata fields at the top (Title, Subtitle, Author, Date), followed by the document outline. Metadata and Outline are independently collapsible vertical accordion sections.
- **Edit → Metadata** opens a structured editor. The first four fields are Title, Subtitle, Author, and Date in the same order as the sidebar; other common Pandoc metadata and writer/template variables follow in meaningful grouped sections (document, EPUB, citations, HTML, LaTeX/PDF, slides, Typst/ConTeXt, and includes/template variables). Pandoc metadata keys are open-ended, so existing unknown root-level keys are shown as editable custom fields and new custom keys can be added. Preserve the advanced raw YAML editor for unrestricted YAML, nested values, and metadata not represented by a dedicated field.
- Dedicated advanced YAML editor for arbitrary YAML.
- On malformed YAML: preserve source, show an issue with location, and limit affected GUI controls until repaired. Never silently repair/discard source.

### Pandoc attributes

Preserve IDs, classes, and key-value attributes on headings, code blocks, images, tables, Divs, and other applicable elements. Advanced → Attributes provides an editor.

### Unknown constructs

When full WYSIWYG support is unavailable, show a recognizable best-effort representation or placeholder, preserve original syntax/source, allow inspection/editing, and report the issue in the Issues panel.

## 7. WYSIWYG feature requirements

### Markdown entry and WYSIWYG formatting

Provide common formatting such as bold, italic, underline where supported, strikeout, superscript/subscript, highlight, inline code, and other Pandoc inline forms.

Interactive is a WYSIWYG editing surface: users apply formatting through the toolbar and editing commands. It does not intercept or transform Markdown syntax as users type. Users who want to author or paste Markdown syntax should use Source or Side-by-Side view; Source edits the raw Pandoc Markdown and Side-by-Side keeps the Source and Interactive surfaces synchronized. Switching views renders existing Markdown using the regular Markdown renderer, but typing markers in Interactive is not an automatic formatting shortcut. There is no automatic Markdown parsing preference.

### Lists and blocks

- Bulleted, numbered, nested, and definition lists.
- Context controls for list type, indent/outdent, numbering style where supported.
- Block quotes.
- Pandoc fenced Divs/callouts, with visual treatment for common classes (note, warning, tip) while preserving classes and attributes.

### Tables

Directly editable cells; add/remove rows and columns; alignment controls; Pandoc-compatible serialization. Preserve complex/unsupported table structures even when not fully visualized.

### Footnotes/endnotes

Inline markers; click to edit note content; standard Pandoc syntax; preserve distinctions where supported.

### Math

Render inline and display LaTeX. Click to edit source. Preserve it through mode changes and serialization.

### Code blocks

Insert → Code Block creates a code block with no language by default. User chooses a language from a searchable dropdown; do not auto-detect. Use a comprehensive, extensible language list. Highlight known languages, show no-language blocks as plain text, and preserve unknown language identifiers with plain-text fallback. Click to edit code and language.

### Images

Support resize, alignment, alt text, captions, replacement, source editing, and Pandoc attributes. Supported references: Base64 data URIs, remote URLs, local/relative paths. Base64 is recommended for portability but not mandatory.

Insert → Image allows a local file or URL and selection of storage approach. Clipboard image paste in WYSIWYG automatically embeds Base64.

When opening Markdown with non-Base64 images, present these choices in this order:

1. Convert all possible images to Base64 (recommended).
2. Preserve all existing references.
3. Review individually.

Show counts for remote, local, and already embedded images. Choice applies to that opening operation only. Explain CORS limitations and that local paths may require a file picker.

Tools → Convert All Images to Base64 processes non-Base64 images sequentially; retrieves what it can; prompts for inaccessible local files; shows progress/current image/count/result; is cancellable; preserves unprocessed references; never silently deletes/substitutes. Treat conversion batch as one undoable operation; already converted items remain converted when cancelled.

Data URI images may require Pandoc `--sandbox=false` when the resource cannot be accessed within sandbox restrictions. Explain that disabling the sandbox is appropriate only for trusted documents.

### Links and attachments

Insert → Link supports web URLs, email addresses, local paths, relative paths, and other URI schemes, with link text and optional title. External links open in a new tab. Other schemes follow browser policy. Links do not embed or copy/download linked files. Non-image attachments are links only.

### Raw HTML/LaTeX

Preserve raw HTML and LaTeX. Show an identifiable visual preview/placeholder in WYSIWYG, allow source editing, and sandbox HTML previews.

### Paste and clipboard

- Ctrl+V in WYSIWYG converts rich text to the closest Pandoc equivalent. Preserve headings, lists, tables, links, emphasis, and images where feasible; simplify unsupported constructs and sanitize external HTML.
- Ctrl+Shift+V / Cmd+Shift+V pastes plain text.
- Copy WYSIWYG as rich text with plain-text fallback.
- Copy Source as exact selected Markdown.
- Side-by-Side copy follows the active pane.

## 8. Citations and bibliographies

- Embed bibliography entries in standard Pandoc `references` metadata as CSL YAML. Do not use BibTeX as the document serialization format.
- Each document has a temporary browser-side citation workspace.
- Import `.bib` files into the workspace.
- Search imported references by author, title, or citation key. Search should filter live; Enter should execute the search without submitting/closing the modal.
- Select one or more results, build Pandoc citation syntax from the selection, then insert that syntax at the editor insertion point.
- Notifications generated while the citation workspace is open must render above the modal, not behind it.
- Deduplicate exact identical entries; do not merge similar-but-not-identical records without user confirmation.
- Only references actually cited are serialized into the Markdown document's embedded `references`.
- Unused imported references remain in the temporary workspace and are lost when the document session is explicitly closed. Reopening the Markdown restores embedded references; unused library entries must be re-imported.
- Standard Pandoc citation syntax.
- Citation objects are clickable/editable, including prefix, suffix, page locators, and other citation attributes.
- Render citations using the selected style where possible.
- Built-in comprehensive searchable collection of popular CSL styles, organized by category, with preview.
- Allow external CSL style URL (`csl: URL`). It requires network access and its continued availability is the user's responsibility.
- Do not add local CSL file import or embedded custom CSL XML editing in the initial scope.

## 9. Outline and navigation

Left sidebar has metadata above the document outline. Outline recognizes heading levels 1–6; click navigates to heading. Drag/drop reorders an entire section including subordinate headings and section content, preserving hierarchy. Reordering is undoable and synchronized across views. Sidebar is collapsible/customizable.

## 10. Search and replace

- Ctrl+F Find; Ctrl+H Find/Replace.
- WYSIWYG searches rendered text; Source searches raw Markdown including YAML frontmatter; split view searches active pane.
- Options: case-sensitive, whole-word, regular expressions; next/previous, replace, replace all.
- Replacements are undoable.

## 11. Interface, appearance, and modes

Desktop-class layout: menu bar, contextual toolbar, tabs, left sidebar, centered editing canvas, bottom status bar.

Menus include File, Edit, View, Insert, Format, Tools, Help, and Settings (exact grouping may be refined, while keeping established commands discoverable).

- Sidebar left, metadata top and outline below.
- Panels should be resizable, hideable, rearrangeable, and customizable where practical.
- Centered readable canvas with max width and consistent typography/spacing. No simulated paper or page breaks.
- Contextual toolbar buttons can be shown/hidden/reordered and reset to defaults.
- View → Focus Mode hides menus/sidebar/tabs and unnecessary UI, leaving canvas/minimal controls plus visible exit and shortcut.
- Typography settings: body font, size, line spacing, max width, heading font/style. These affect only display/editing in the web app, not the Markdown document or its formatting.
- Themes: System, Light, Dark; persistent.
- Spellcheck uses browser-native spellchecking, togglable; no bundled spellcheck engine.
- Autosave delay preference. Automatic Markdown interception is intentionally not provided; Markdown authoring uses Source or Side-by-Side view.

## 12. Keyboard shortcuts

Both WYSIWYG and Source should support applicable shortcuts. Use Command instead of Ctrl on macOS.

| Action | Shortcut |
|---|---|
| Bold | Ctrl+B |
| Italic | Ctrl+I |
| Underline | Ctrl+U |
| Link | Ctrl+K |
| Code | Ctrl+Shift+K |
| Recovery snapshot | Ctrl+S |
| Undo | Ctrl+Z |
| Redo | Ctrl+Shift+Z or Ctrl+Y |
| Cut / Copy / Paste | Ctrl+X / Ctrl+C / Ctrl+V |
| Select all | Ctrl+A |
| Find / Find-Replace | Ctrl+F / Ctrl+H |
| Numbered list | Ctrl+Shift+7 |
| Bullet list | Ctrl+Shift+8 |
| Block quote | Ctrl+Shift+9 |
| Download Markdown | Ctrl+Shift+S |
| Open file | Ctrl+Shift+O |
| New document | Ctrl+Shift+N |
| Close document | Ctrl+Shift+W |
| Toggle sidebar | Ctrl+Shift+M |
| Toggle editing mode | Ctrl+Shift+E |

Avoid overriding standard browser shortcuts unnecessarily (notably Ctrl+O, Ctrl+W, Ctrl+N). Help → Keyboard Shortcuts shows the reference. Settings → Keyboard Shortcuts supports customization, conflict detection, and reset to defaults.

## 13. Settings portability

Settings → Export Settings / Import Settings handles application preferences only. Export as downloadable JSON.

Include appearance, typography, toolbar, shortcuts, layout, editing preferences, Markdown extensions. Exclude documents, editing history, and citation libraries.

Import replaces all preferences after confirmation. Reject invalid/incompatible files with a clear explanation.

## 14. Recovery and backup

### Browser session recovery

Use IndexedDB for open documents, contents, edit state, per-document undo/redo history, metadata, temporary citation libraries, tab/session information, and recovery state. Auto-save after editing inactivity (default five seconds, user-configurable). Ctrl+S forces an immediate snapshot.

Restore the previous session automatically on app reopen, including open tabs, document state, history, citation workspaces, and relevant view settings.

Request persistent storage where supported. Warn prominently about storage unavailability, quota problems, or failed saves; never silently discard editing data.

### Recovery backup UI

Place both operations under **Settings → Backup & Restore**, not File:

- Export Recovery Backup.
- Import Recovery Backup.

Recovery backup includes all open documents, metadata, edit states, undo/redo history, temporary citation libraries, tab/session state, and necessary recovery information. It is distinct from Markdown and settings backups.

**Import replaces the entire current session** after explicit confirmation. Validate the backup before replacement. Invalid/incompatible input must be rejected without changing the current session. Cancel also leaves the current session unchanged.

## 15. Issues and warnings

Status bar indicates document issues. An Issues panel identifies parsing errors, unsupported/partial constructs, unresolved references, and compatibility warnings. Clicking an issue navigates to the relevant content and offers a remedy when possible.

Markdown download remains allowed with issues. Significant unresolved issues prompt a warning before download but do not block the operation or trigger automatic modifications.

## 16. Responsive, offline, privacy, and security

- Desktop and tablet first; prioritize large tablets in landscape, including 14.6-inch Samsung Galaxy Tab S11 Ultra. Phone/smaller tablet layouts may simplify the UI. Touch and attached keyboard support.
- Installable PWA. Core editing, local recovery, and Markdown downloads work offline after initial load/install. Remote URLs, remote images, external CSL URLs, and update checks need network.
- Bundle dependencies/assets locally; avoid CDNs.
- No analytics, telemetry, tracking, cloud storage, or document upload. Documents/history/citation libraries remain local unless user explicitly exports/downloads them.
- Sanitize pasted HTML; sandbox raw HTML previews.
- Do not imply that browser storage is equivalent to a permanent backup. Recommend regular Markdown downloads or recovery backups for important work.

## 17. Updates and data migrations

Check for app updates when online. Download in background, notify user, offer Reload and Update, and apply on next launch where appropriate. Do not interrupt editing or lose recovery state.

Use version-aware storage migrations. Retain old data until migration succeeds. On failure, warn and preserve recovery options/data.

## 18. GitHub repository and CI/deployment

Conventional source repository should contain source, `package.json`, lockfile, build config, GitHub Pages workflow, README, LICENSE, PWA assets, and Dependabot config. Do not commit generated build output.

- GitHub Actions builds and deploys generated static output to Pages on pushes/merges to `main`; workflow can be manually triggered.
- Pull requests get build verification.
- `.github/workflows/test.yml` runs the complete Node.js test suite on every push to `main`; it can also be manually dispatched.
- When a GitHub Release is published, `.github/workflows/release-website-zip.yml` checks out the release tag, installs dependencies, runs `npm run build`, zips the contents of `dist/`, and attaches `pandoc-markdown-editor-<tag>-website.zip` to that Release using the GitHub CLI and the workflow token. It has `contents: write` permission. Unsafe tag characters are normalized for the filename. Re-running the workflow replaces an existing asset with the same name (`--clobber`). Draft releases only trigger when published. The workflow must exist on the default branch before the release event.
- **Immutable Release limitation:** GitHub blocks adding/replacing assets after an immutable Release is published. This published-event workflow therefore requires immutable Releases to be disabled for the repository/organization. If immutable Releases are enabled, change the release process to build and attach the ZIP while the Release is still a draft, then publish it. The workflow emits a specific error if upload is rejected.
- Dependabot weekly updates for npm/package dependencies and GitHub Actions; group updates where practical; do not auto-merge; build verify update PRs.
- The initial release did not include an automated test suite; Node.js regression tests were subsequently added and are run with `npm test` and the main-branch GitHub Actions test workflow.

## 19. Approved scope exclusions for initial release

No backend, login/accounts, cloud sync/storage, direct filesystem modification, editing original files in place, GitHub writeback, local CSL file import, embedded custom CSL XML editor, embedded non-image attachments, or automatic code-language detection.

## Decisions confirmed after milestone 1.1.0

- The user approved a **real offline CSL/citeproc processor** with a curated built-in style collection. Style-accurate in-editor citation and bibliography output is expected; approximate formatting is not the intended final state.
- The user selected **MathJax** for local LaTeX rendering.
- The user explicitly requires `PROJECT_CONTEXT.md` to be updated in every repository ZIP delivery.

## 20. Current repository and implementation status

### Current implementation architecture

The delivered source uses modular native JavaScript and browser APIs, not a UI framework. Version 1.4.0 adds one pinned npm runtime dependency: `pandoc-wasm@1.1.0` (official Pandoc 3.9 WASM) plus its transitive `@bjorn3/browser_wasi_shim@0.4.2` dependency. `npm ci` prepares the package runtime as static browser assets under ignored `vendor/pandoc/`; the build copies it into `dist/vendor/pandoc/`. The initial implementation uses a small custom static build/dev/preview setup rather than Vite. This is an implementation-level choice made under the user's delegation; retain or change it only based on a clear engineering reason.

The current source tree (see README for latest inventory) includes:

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
  vendor/mathjax/
    LICENSE
    es5/ (MathJax 3.2.1 TeX/CHTML component, Physics extension, and fonts)
  service-worker.js
scripts/
  build.mjs
  dev.mjs
  prepare-pandoc-wasm.mjs
  preview.mjs
src/
  app.js
  main.js
  styles.css
  project-config.js
  core/
    backup.js
    citations.js
    csl-catalog.js
    footnotes.js
    history.js
    markdown.js
    math.js
    metadata.js
    settings.js
    editor-format.js
    metadata-fields.js
    export-formats.js
    pandoc-export.js
    storage.js
    utils.js
index.html
package.json
package-lock.json
README.md
LICENSE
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
  metadata-editor.test.js
  export-formats.test.js
```

Build output is written to `dist/`. Node.js 20 or later is specified in the README. `src/project-config.js` is the central place to configure project URLs after the repository is created.

### Implemented in the first runnable milestone (as documented by the delivered README)

- Static app shell and responsive desktop/tablet layout.
- Interactive, Source, and Side-by-Side modes.
- Basic Markdown rendering/serialization: headings, paragraphs, emphasis, lists, block quotes, fenced code, simple pipe tables, links, and images.
- YAML frontmatter preservation and basic title/author/date editing.
- Multiple tabs; local file opening, URL opening, Markdown entry, Markdown download.
- IndexedDB session recovery, configurable autosave delay, Ctrl/Cmd+S snapshots.
- Undo/redo snapshots.
- Recovery backup export/import.
- Settings export/import.
- Basic search/replace, issue notices, browser spellcheck toggle, theme and typography preferences.
- PWA manifest and offline application-shell caching.
- GitHub Actions Pages deployment, PR build verification, Dependabot configuration.

### Implemented in feature milestone 1.1.0

- A document-scoped, browser-local citation library with common BibTeX import, duplicate detection, key-conflict suffixing, citation search, citation cluster insertion/editing, prefixes, locators, suffix text, author suppression, and author-in-text syntax.
- CSL YAML serialization and parsing for the supported reference fields. References metadata is reconciled to citation keys when the document is edited visually, when leaving Source mode, and before Markdown download. Unused imported items remain in the temporary IndexedDB document session.
- A citation preview selector with common author-date and numeric families, plus support for recording a supplied `csl:` URL in frontmatter. The in-editor preview is approximate and is not a citeproc/CSL engine.
- Native Pandoc footnote definitions and references (`[^id]`) plus inline notes (`^[…]`), with click-to-edit controls.
- Inline and display LaTeX nodes with exact source stored in Markdown delimiters and a dependency-free MathML preview for a common subset of TeX commands.
- Selective batch conversion of external Markdown image URLs into Base64 data URLs, including duplicate URL grouping, per-item status, size limits, and explicit CORS failure reporting.
- Offline service-worker caching for the new modules.

### Implemented in feature milestone 1.2.0

- Replaced the hand-written MathML subset preview with a locally bundled MathJax 3.2.1 `tex-chtml-full` browser component using CommonHTML output and local WOFF font assets. The Physics extension is also bundled locally and enabled explicitly. MathJax 3.2.1 was the locally available distribution; the newer MathJax 4 line was not downloaded because outbound package access was unavailable. MathJax does not rely on a CDN; the service worker precaches the runtime, extension, font loader, and font files.
- Preserved the original LaTeX source and Pandoc delimiters in the editor's non-editable math nodes; typeset output is regenerated from the stored source whenever the visual canvas is rebuilt.
- Bundled 15 CSL style files and 56 CSL locale files locally, added a catalogue manifest and citation-workspace style selector using official style titles/categories, and precached the assets for offline use.
- Added `THIRD_PARTY_NOTICES.md` with MathJax Apache 2.0 and CSL CC BY-SA 3.0 attribution/license information.
- Updated application/cache version to 1.2.0.

**Historical citation limitation (version 1.2.0):** at that milestone, the CSL style and locale *data* were bundled but no citeproc runtime was integrated. Version 1.4.0 adds Pandoc's built-in citeproc through the local Pandoc WASM export runtime; exports can format document-embedded CSL references. In-canvas citation and bibliography decorations remain simplified/approximate, so style-accurate live preview is still a separate future task.


### Implemented in Markdown entry simplification milestone 1.4.2

- Removed the **Enter Markdown** action from the welcome screen. The welcome screen now offers only New Document, Open File, and Open URL.
- Deleted the `enterMarkdown()` dialog implementation, its temporary textarea and modal markup, and the corresponding welcome-button and menu-action bindings. No standalone Markdown-entry window remains.
- Markdown entry remains available through the regular editing workflow: create a new document, switch to Source or Side-by-Side view, and type or paste Pandoc Markdown. Normal editor paste handling is unchanged.
- Updated the README, project context, package/app/About version labels, and service-worker cache version to 1.4.2.
- Added regression coverage that the welcome screen has no Markdown-entry action and that no dialog implementation or event binding remains.

### Implemented in Interactive Markdown interception removal milestone 1.4.1

- Removed automatic Markdown interception from Interactive mode at the user's request. Users who want to type or paste Markdown syntax use Source or Side-by-Side view; Interactive remains WYSIWYG with toolbar-driven formatting.
- Deleted the `beforeinput` interception, inline/block shortcut recognizers, caret-rewrite/render-rebuild helpers, pending block-conversion state, keyup retry path, and the `src/core/autoformat.js` module. The unrelated toolbar block-tag mapping now lives in `src/core/editor-format.js`.
- Removed the automatic Markdown setting and Preferences checkbox. Older saved or imported settings containing the removed `automaticMarkdown` key are accepted but the obsolete key is discarded.
- Simplified Interactive input handling to serialize the current WYSIWYG canvas through the normal document update/history path. Source and Split view Markdown editing and rendering remain unchanged.
- Kept ordinary Undo/Redo snapshots and typing coalescing. Undo and redo now reset the coalescing timestamp, so the next edit starts a fresh undo group rather than accidentally merging into the edit that preceded the undo/redo. Removed autoformat-specific undo checkpoints.
- Added regression coverage proving Interactive has no Markdown interception, Source/Split still process Markdown, toolbar block-style synchronization remains, legacy preferences are discarded, and regular undo/redo boundaries behave consistently.
- Updated the service-worker shell cache, package/app versions, README, and current source inventory for version 1.4.1.

### Historical implementation milestone 1.4.0 (Interactive Markdown interception later removed in 1.4.1)

- At this milestone, Interactive Markdown shortcuts were temporarily implemented; this behavior and its source code were removed in 1.4.1 at the user's direction.
- Hardened live automatic Markdown conversion using `beforeinput` so completed inline markers are replaced before the browser inserts the final delimiter. The canvas is immediately regenerated from the serialized Markdown, and the caret is restored after the formatted node. Existing `input` and `keyup` fallbacks remain for alternate browser/input-method event sequences. Block prefix conversions continue to retain an editable empty heading/list/quote until text is entered.
- Synchronized the block-style toolbar with the current editable block on selection changes, input, keyup, and after the Enter key. If the editor retains focus but the browser momentarily exposes an outside/detached selection while leaving a heading, the toolbar resets to Paragraph. Added Heading 5 and Heading 6 choices.
- Added **File → Export Document** and removed the redundant **File → Enter Markdown** menu item. At version 1.4.0 the welcome-screen paste action still existed; it was subsequently removed in version 1.4.2. The export dialog runs Pandoc WASM locally in the browser and downloads the selected output. Pandoc's built-in citeproc is enabled so embedded CSL references can be formatted in exported documents. The default format is DOCX.
- Required output formats are TXT/plain text, DOCX, standalone HTML, and RTF. Additional formats are ODT, EPUB, PPTX, LaTeX source, Typst source, AsciiDoc, reStructuredText, Org, MediaWiki, Textile, DocBook 5, and TEI. Pandoc's built-in citeproc is enabled for export and uses CSL references embedded in the document frontmatter. PDF is not offered because WASM cannot launch the external PDF engines.
- Pinned `pandoc-wasm@1.1.0` and its `@bjorn3/browser_wasi_shim@0.4.2` dependency. Added `scripts/prepare-pandoc-wasm.mjs` to copy the official WASM binary, browser core, and shim into `vendor/pandoc/` and rewrite the shim import for static same-origin hosting. `npm ci` and the production build prepare this ignored runtime directory; the service worker caches runtime assets after first fetch.
- Updated README, project context, and third-party notices for export capabilities, local conversion/privacy, installation/build requirements, and runtime licensing.
- Added regression tests for the export catalogue/options/menu/loader and the formatting-toolbar reset after Enter.

**Validation for version 1.4.0:** `npm test` passes all 64 Node tests. JavaScript syntax checks are completed for source and scripts. The production build could not be executed in this environment because the npm registry is unreachable and the pinned WASM package is not installed; `npm ci` must complete on a network-enabled machine before `npm run build`. Live-browser interaction testing remains blocked by this environment's Chromium URL-access policy, so the beforeinput/selection flows still need manual acceptance testing in a normal browser.

### Historical Interactive rendering and metadata editor milestone 1.3.8 (its Markdown interception was removed in 1.4.1)

- Hardened Interactive automatic Markdown conversion with a keyup fallback after the input event. The fallback retries only on Markdown delimiter and space keys, and it becomes a no-op when the input handler already converted the text. Inline conversions immediately rebuild the live canvas from the updated Markdown and restore the caret, rather than waiting for a Source/Interactive mode switch.
- Kept completed inline conversions (emphasis, strong emphasis, strikeout, and inline code) compatible with either closing-marker completion or a following space. Block-prefix shortcuts continue to create editable headings, lists, and block quotes.
- Added **Subtitle** to the left Metadata panel and to common metadata read/write behavior. Sidebar metadata updates now target only root-level keys and can safely replace a previously list-valued field such as `author` without leaving stale nested YAML lines.
- Made Metadata and Outline independently collapsible sidebar sections. Their state is local to the current UI session.
- Added **Edit → Metadata**, a grouped metadata dialog. The first four fields are Title, Subtitle, Author, and Date in the exact sidebar order. Additional groups cover core document metadata, citations/bibliographies, HTML output, LaTeX/PDF, slides, ConTeXt/Typst, includes, and common template variables. Existing unlisted metadata keys appear in an Additional/custom section and may be added, renamed, edited, or removed. The raw YAML editor remains available for unrestricted editing.
- Added conservative top-level YAML helpers that update field entries while retaining untouched values, including nested sequences/maps and block scalars. Block-scalar values are indented separately from their `|` or `>` indicator so that the generated YAML remains structurally valid.
- Added regression tests for the keyup retry wiring, subtitle/common metadata operations, nested YAML preservation, custom metadata editing helpers, and valid block-scalar indentation. The application/cache version was 1.3.8 at that milestone; the current release is 1.4.0.

**Validation for version 1.3.8:** `npm test` passes all 51 Node tests. Production build and complete syntax/cache validation are run for the release archive. Chromium-based interactive testing could not be completed in this environment: its browser policy blocks both localhost and file URLs. The tests therefore verify shortcut recognition, DOM-update wiring, metadata helper behavior, and YAML transformations, but do not replace a user-side real-browser acceptance test.

### Historical Interactive autoformat and CI milestone 1.3.7 (its Markdown interception was removed in 1.4.1)

- Moved **Help** after **Settings** in the top-level menu.
- Added the first Interactive automatic Markdown conversion path for inline emphasis, strong emphasis, strikeout, inline code, headings, lists, and block quotes, with a literal-Markdown undo checkpoint.
- Added Node regression tests for shortcut recognition, menu order, editor input wiring, and literal punctuation restoration.
- Added `.github/workflows/test.yml`, which runs `npm test` on every push to `main` and supports manual dispatch. Kept pull-request build verification in `verify.yml`.
- Added the autoformat module to the offline service-worker precache and bumped app/package/cache versions to 1.3.7. The live-rendering reliability fix and additional browser event fallback are documented in milestone 1.3.8 above.

**Validation for version 1.3.7:** `npm test` passed all 38 Node tests and `npm run build` succeeded. Browser-level testing was not part of that milestone; the follow-up 1.3.8 work was prompted by the reported live Interactive rendering regression.

### Implemented in citation insertion reliability hotfix milestone 1.3.6

- Replaced the visual editor's citation insertion dependency on deprecated `document.execCommand('insertHTML')` with synchronous DOM `Range.createContextualFragment()` and `Range.insertNode()` insertion. The saved insertion range is reused when it remains attached to the active editor; if it becomes detached, insertion falls back to the end of the editor canvas.
- Added post-insertion verification: all citation keys requested by the selected Pandoc citation syntax must be present in the editor's serialized Markdown before style or reference metadata is written. Failed insertion returns a visible warning and does not silently persist only `markdown_editor_csl_style`.
- Applied the same selected-key verification to Source mode, before committing YAML metadata.
- Added a small DOM insertion helper with Node-level tests for saved-range insertion, detached-range fallback, and empty-fragment failure. Added application-flow tests ensuring the visual path uses Range insertion instead of `execCommand('insertHTML')` and verifies the citation before writing style metadata.
- Added the helper to the offline service-worker precache and bumped app/package/cache versions to 1.3.6.
- Browser interaction testing remains deferred per user instruction. Node-level tests and production build validate the insertion helper and integration wiring, but do not substitute for manual browser verification.

**Validation for version 1.3.6:** `npm test` passes all 29 Node tests, including direct tests of saved-range insertion, detached-range fallback, and insertion-result verification when a citation key already exists elsewhere. `npm run build` succeeds. All 121 service-worker precache entries exist in the generated build with no missing or duplicate paths. Browser interaction tests remain deferred at the user's request; the helper tests use a small DOM-range test double and are not a substitute for testing in a real browser.

### Implemented in citation insertion regression hotfix milestone 1.3.5

- Fixed a regression introduced in 1.3.4 that could close the native Citation workspace dialog without actually saving the new or updated citation. The workspace used a `<form method="dialog">`; relying on its submit event to prevent native dialog submission was not dependable across browser behavior.
- Removed the workspace form wrapper, changed the **Insert Citation** / **Update Citation** control to `type="button"`, and moved the save action to its explicit `click` handler. The handler now validates and commits the citation first, then closes the dialog, and displays the success notification only after the save succeeds. A failed validation leaves the workspace open and preserves the user's inputs.
- Kept Enter-key protections for search and other inputs; the primary button remains keyboard-operable because it is a real button.
- Added a regression test that verifies a new citation's selected reference keys are converted into Pandoc syntax, as well as tests that enforce the explicit-click-before-close flow and verify that new citation insertion calls the editor insertion helper with cited-reference synchronization enabled.
- Bumped the app/package/service-worker cache version to 1.3.5 so installed clients do not retain the prior citation action code.

**Validation:** `npm test` passes all 23 Node tests; `npm run build` succeeds; all application and build-script JavaScript passes `node --check`; all 120 service-worker precache paths exist in the generated build with no duplicate entries. Browser interaction testing remains deferred at the user's request.

### Implemented in citation editing/update hotfix milestone 1.3.4

- Reworked the Citation workspace save path so Insert Citation / Update Citation is handled by the form `submit` event. The app now validates and applies the citation/document changes before explicitly closing the native dialog, instead of relying on a `close` event to read form state and mutate the document after modal closure.
- Existing-citation edits verify that the captured citation node is still attached to the active document canvas before modifying it; otherwise, a visible warning asks the user to reopen the citation rather than silently losing the update.
- Changed checkbox selections are converted into Pandoc citation syntax automatically when Insert Citation or Update Citation is pressed. Changes to prefix, locator, suffix, suppress-author, or author-in-text controls are also applied on save. The **Use selected references** button remains available to preview the generated syntax.
- Manual edits to the Pandoc citation-syntax text area take precedence over the checkbox selection. This prevents the automatic builder from overwriting a user's deliberately authored syntax.
- Citation style changes are committed to document metadata before the canvas is rerendered, so all citation previews refresh from the newly selected document style. The current style system is still an approximate preview; a full offline citeproc engine is not integrated.
- Fixed serialization of a citation node that is a direct child of the editor root. The block serializer now uses the citation's stored Pandoc source rather than serializing its formatted preview label.
- Added regression tests for changing one/multiple selected references, detail-field regeneration, manual syntax precedence, unchanged selections, submit-before-close behavior, attached-node validation, and root-level citation serialization.
- Updated application/package/service-worker cache version to 1.3.4 and added the new citation-edit helper to the offline app-shell precache.

**Validation:** `npm test` passes all 19 Node tests; JavaScript syntax checks and `npm run build` pass. Browser-based interaction testing remains deferred at the user's request.

### Implemented in citation-results layout hotfix milestone 1.3.3

- Fixed a layout bug in the Citation workspace where the search count updated (for example, “Showing 2 of 92 reference(s)”) while the matching reference rows were not visible. The count/status and result viewport are now grouped in a dedicated `.citation-results` flex item.
- The results group and list explicitly use `flex: 0 0 auto`; the list has a visible minimum height, a bounded maximum height, and its own overflow scrolling. This prevents the list from collapsing under the height-constrained, vertically flexed dialog content while preserving scrolling for large imported libraries. Individual result rows also explicitly retain their layout and text color.
- Added a clear empty-results message and accessible labels for the results region.
- Added a static layout regression test to guard the non-shrinking results container, minimum list height, and visible flex result rows.
- Updated the application/package/service-worker cache version to 1.3.3.

**Validation:** `npm test`, JavaScript syntax checks, service-worker precache integrity checks, and `npm run build` are run for this release. Browser-based testing remains intentionally deferred at the user's request.

### Implemented in citation-workspace hotfix milestone 1.3.2

- Fixed imported-reference notifications appearing behind the native Citation workspace modal. `showToast` now mounts notifications inside the active dialog's top layer and moves them back to the document body when the dialog closes.
- Added a visible Search action and live result count to the citation reference list. Filtering supports citation keys, titles, and formatted author/year summaries.
- Fixed Enter in the Search references field. Because the workspace uses a native `<form method="dialog">`, Enter previously triggered implicit form submission and closed the workspace. Enter now prevents that default, reapplies the filter, and focuses the first matching result. Non-textarea form inputs no longer accidentally submit the dialog; the Insert/Update button remains the only allowed submitter.
- Made close and cancel controls explicit buttons so they cannot become implicit form submitters.
- Added step-by-step workspace guidance: select reference checkbox(es), choose **Use selected references**, review/edit the generated Pandoc citation syntax, then choose **Insert Citation**.
- Added automated tests for BibTeX-derived reference searching by key/title/author, empty-query behavior, and citation syntax generation.
- Updated the application/package/service-worker cache version to 1.3.2; the cache name is bumped to replace the previous shell.

**Validation:** run `npm test` and `npm run build`; browser-based testing is intentionally deferred as requested. This is a workflow/usability correction only; a full CSL/citeproc engine remains outstanding and is not claimed in this release.

### Implemented in hotfix milestone 1.3.1

- Fixed inline math inserted as a direct child of the WYSIWYG canvas. The block serializer previously traversed the node's visible fallback text instead of recognizing its `data-latex` payload, which discarded the `$` delimiters. The resulting raw `\frac{1}{2}` text was then parsed as ordinary Markdown/source text on the next render. The serializer now routes top-level inline math nodes through the same source-preserving inline serializer used for math nested in paragraphs.
- Kept display-math serialization unchanged; display nodes continue to serialize as `$$` blocks (or the original `\[` / `\]` pair).
- Added regression tests for both root-level inline math insertion and inline math nested within a paragraph.
- Updated application/package/cache version to 1.3.1.

**Validation:** `npm test` passes all five Node tests; JavaScript syntax checks and the static build pass. Browser-based testing remains deferred at the user's request.

### Implemented in feature milestone 1.3.0

- Math insertion dialog normalizes a single outer wrapper (`$…$`, `$$…$$`, `\(…\)`, or `\[…\]`) and applies the selected output mode consistently. Inline insertion serializes as single-dollar math; display insertion serializes with `$$` on separate lines. Existing delimiters are not doubled. Editing math also normalizes pasted wrapper syntax.
- Removed ellipses from Insert-menu item labels.
- Updated service worker cache version to 1.3.0. Precache installation tolerates individual missing resources rather than failing the entire install; fetches use network-first with cached fallback, including navigation, to reduce stale HTML/application-module combinations on ordinary refresh while retaining offline fallback.
- Updated version labels, package metadata, README, and this handoff.

**Validation:** the 1.3.0 milestone added three Node test cases for plain LaTeX, the four wrapper types, whitespace trimming, and malformed/unmatched delimiters; JavaScript syntax checks and the static build passed. Browser testing was deferred.

**Citation engine status:** the approved offline citeproc integration remains outstanding. The attempted npm package retrieval timed out in the 1.3.0 build environment, and the available local citeproc-lua implementation is not a directly usable browser JavaScript runtime. No full CSL processor is claimed in this milestone.

### Not yet implemented to the full approved specification

- Comprehensive Pandoc Markdown parsing/serialization and preservation of every extension/attribute combination.
- Robust structured editor engine, reliable selection mapping, full transactional model, and unified history across every operation.
- Full syntax-highlighted source editor; structural split-view scroll mapping; all required shortcuts.
- Style-accurate citeproc/CSL rendering inside the Interactive editor. Pandoc WASM's built-in citeproc is available for document export, while the in-canvas preview remains simplified. Complete BibTeX/BibLaTeX parsing including macro expansion and cross-reference resolution.
- Full TeX/LaTeX compatibility for every environment, custom macro, external package, and Pandoc math extension. MathJax 3.2.1 now covers a substantially wider TeX subset, including the local Physics extension, but is not a substitute for arbitrary external LaTeX packages.
- Advanced table editing and complete Pandoc attributes editor.
- Local-file/relative-path image resolution independent of the app's hosting origin.
- Sandboxed raw HTML/LaTeX preview, advanced YAML validation, full formatting controls, and comprehensive accessibility/browser testing.
- Production acceptance and extensive device/browser testing.

The current Markdown parser is still intentionally smaller than Pandoc. It is not a Pandoc implementation. Constructs it does not understand may be displayed as source placeholders only in common cases; do not assume reliable round-tripping for arbitrary Pandoc Markdown. Preserve original files and test against copies of important documents until comprehensive parser/serializer compatibility is implemented.

### Validation for version 1.2.0

Version 1.2.0 validation includes JavaScript syntax checks, a successful static build, verification that all 120 service-worker precache URLs exist (with no duplicates), XML parsing of all 15 CSL styles and 56 locale files, CSL catalogue/file consistency checks, and MathJax 3.2.1 typesetting smoke tests for fractions/summations, aligned display equations, matrices, Physics derivatives, chemical equations, and mathtools paired delimiters. A citation-decoration runtime bug caused by an undefined preview-style variable was corrected; numeric preview classification now uses the CSL catalogue metadata. Browser-based interactive testing remains incomplete in this environment. The citeproc processor is not integrated and therefore is not covered by validation.

### Previous validation for version 1.1.0

Re-ran JavaScript syntax checks for application and core modules, tested common BibTeX-to-CSL YAML conversion and YAML round-trip, tested citation key detection including citations in parenthetical form and exclusions in code/URLs, checked footnote extraction/update, checked MathML construction, and completed `npm run build`. Interactive end-to-end browser testing was not completed in this environment, so test the new dialogs and editing flows in current Chrome/Firefox/Safari before relying on them for critical documents.

## 21. Recommended development priorities

A future assistant should first inspect the current code and identify the best incremental path. Suggested priority order:

1. **Content safety and round-trip fidelity:** establish a robust document model and parser/serializer strategy that can preserve unsupported Pandoc constructs. Consider a proven parser/library or a compatible extension architecture; verify license, browser compatibility, bundle size, and offline support before choosing dependencies.
2. **Structured WYSIWYG/editor foundation:** avoid fragile text-area substitutions for the full feature set; ensure stable selection mapping, transactions, and a unified document model.
3. **Source editor and split synchronization:** implement highlighting, YAML support, editor affordances, structural position mapping, and unified history.
4. **Core Pandoc features:** metadata/attributes, tables, footnotes, math, Divs, code blocks, lists, and raw content representations.
5. **Citations and CSL workflow.**
6. **Image resolution/import and conversion workflow.**
7. **Accessibility, browser/device testing, PWA/update/migration hardening, and acceptance pass.**

This is a suggested sequence, not a new mandatory user-approved schedule. Preserve the user's ability to reprioritize.

## 22. Copy/paste prompt for a new ChatGPT conversation

> I am continuing development of my Pandoc Markdown Editor project. Please read `PROJECT_CONTEXT.md` and `README.md` in the attached project before making recommendations or changes. The context file contains the approved requirements, decisions from the original design conversation, and the honest status of the initial implementation. Please inspect the actual source code before editing. Keep approved requirements distinct from implemented features, preserve existing behavior and data integrity, and do not claim full Pandoc compatibility unless it has been demonstrated. I have delegated architecture and library choices to you, so make maintainable decisions that fit the static GitHub Pages, offline-first, local-storage design. Start by summarizing the current project state and the next concrete implementation step. Do not restart product discovery or ask me to repeat decisions already documented here.

---

**End of handoff.** Update this file as important product decisions or implementation status change.
