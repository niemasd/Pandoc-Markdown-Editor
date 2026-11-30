import { markdownToHtml, htmlToMarkdown, findUnsupportedConstructs } from './core/markdown.js';
import { splitFrontmatter, readCommonMetadata, updateYamlFields, combineFrontmatter, splitTopLevelYamlEntries, updateTopLevelYamlEntries } from './core/metadata.js';
import { PANDOC_METADATA_FIELD_GROUPS, PANDOC_METADATA_KEYS } from './core/metadata-fields.js';
import { createHistory, pushHistory, undoHistory, redoHistory } from './core/history.js';
import { saveSession, loadSession, clearSession, savePreferences, loadPreferences, requestPersistentStorage, getStorageEstimate } from './core/storage.js';
import { buildBackup, validateBackup } from './core/backup.js';
import { DEFAULT_SETTINGS, mergeSettings, validateSettingsImport } from './core/settings.js';
import { uid, downloadBlob, safeFilename, escapeHtml, encodeBase64Utf8, decodeBase64Utf8 } from './core/utils.js';
import { PROJECT_LINKS } from './project-config.js';
import { parseBibTeX, parseCslYaml, serializeCslYaml, extractCslYamlBlocks, replaceYamlTopLevelBlock, citationKeys, citedReferenceIds, citationPreview, formatReferenceSummary, filterCitationReferences, buildPandocCitation } from './core/citations.js';
import { resolveCitationSourceForSave, citationInsertionWasSerialized } from './core/citation-edit.js';
import { insertFragmentAtRange } from './core/dom-insertion.js';
import { extractFootnoteDefinitions, upsertFootnoteDefinition, nextFootnoteId } from './core/footnotes.js';
import { mathNodeHtml, mathBlockToHtml, renderMathNodes, normalizeMathSource } from './core/math.js';
import { CSL_STYLE_CATALOG } from './core/csl-catalog.js';
import { matchBlockMarkdownAutoformat, matchInlineMarkdownAutoformat, blockStyleValueFromTagName } from './core/autoformat.js';
import { PANDOC_EXPORT_FORMAT_GROUPS, getPandocExportFormat, createPandocExportFilename, createPandocExportOptions } from './core/export-formats.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const dialog = $('#app-dialog');
dialog?.addEventListener('close', () => { dialog.className = 'app-dialog'; });
const fileInput = $('#file-input');
const imageInput = $('#image-input');
const backupInput = $('#backup-input');
const settingsInput = $('#settings-input');
const citationInput = $('#citation-input');

const state = {
  documents: [], activeId: null, mode: 'interactive', settings: { ...DEFAULT_SETTINGS },
  focusMode: false, autosaveTimer: null, autosaveInProgress: false, lastSavedAt: null, cslStyleCatalog: CSL_STYLE_CATALOG,
  sidebarSections: { metadata: false, outline: false }, pendingBlockAutoformat: null,
  storageAvailable: true, sidebarVisible: true, activePane: 'interactive',
  appVersion: '1.4.0', findTerm: '', findReplace: false, pendingInsertion: null, citationDialogStyle: 'apa', citationDialogEditing: null, citationDialogOriginalSelection: [], citationDialogSourceManuallyEdited: false, citationDialogSyntaxOptionsChanged: false
};

function currentDoc() { return state.documents.find(doc => doc.id === state.activeId) || null; }
function makeDocument(content = '', filename = 'untitled.md') {
  const { yaml } = splitFrontmatter(content);
  const metadata = readCommonMetadata(yaml);
  const references = parseCslYaml(yaml);
  const styleMatch = yaml.match(/^markdown_editor_csl_style:\s*([^\n]+)/m);
  return {
    id: uid(), content, filename, title: metadata.title || filename.replace(/\.(md|markdown|txt)$/i, '') || 'Untitled',
    dirty: false, lastDownloadedAt: null, history: createHistory(content), citationLibrary: references, citationStyle: styleMatch ? styleMatch[1].replace(/^['\"]|['\"]$/g, '') : 'apa', createdAt: new Date().toISOString()
  };
}

function makeShell() {
  $('#app').innerHTML = `
    <div class="application" id="application">
      <header class="topbar">
        <div class="brand-lockup"><span class="brand-mark">P</span><span class="brand-name">Pandoc Markdown Editor</span><span class="version-tag">1.4.0</span></div>
        <nav class="menu-bar" aria-label="Application menu">
          <button class="menu-trigger" data-menu="File">File</button>
          <button class="menu-trigger" data-menu="Edit">Edit</button>
          <button class="menu-trigger" data-menu="View">View</button>
          <button class="menu-trigger" data-menu="Insert">Insert</button>
          <button class="menu-trigger" data-menu="Format">Format</button>
          <button class="menu-trigger" data-menu="Tools">Tools</button>
          <button class="menu-trigger" data-menu="Settings">Settings</button>
          <button class="menu-trigger" data-menu="Help">Help</button>
        </nav>
        <div class="topbar-actions"><button class="icon-button" id="focus-toggle" title="Focus mode">◫</button><button class="icon-button" id="theme-toggle" title="Toggle theme">◐</button></div>
      </header>
      <div class="menu-popover" id="menu-popover" hidden></div>
      <div class="tabbar" id="tabbar"><div class="tabs" id="tabs"></div><button class="tab-new" id="new-tab" title="New document">＋</button></div>
      <div class="toolbar" id="toolbar">
        <div class="toolbar-group">
          <button class="tool-button" data-command="undo" title="Undo (Ctrl+Z)">↶</button>
          <button class="tool-button" data-command="redo" title="Redo (Ctrl+Shift+Z)">↷</button>
        </div><span class="tool-divider"></span>
        <div class="toolbar-group">
          <select id="block-style" aria-label="Block style"><option value="p">Paragraph</option><option value="h1">Heading 1</option><option value="h2">Heading 2</option><option value="h3">Heading 3</option><option value="h4">Heading 4</option><option value="h5">Heading 5</option><option value="h6">Heading 6</option><option value="blockquote">Block quote</option><option value="pre">Code block</option></select>
        </div><span class="tool-divider"></span>
        <div class="toolbar-group">
          <button class="tool-button text-tool" data-command="bold" title="Bold (Ctrl+B)"><b>B</b></button>
          <button class="tool-button text-tool" data-command="italic" title="Italic (Ctrl+I)"><i>I</i></button>
          <button class="tool-button text-tool" data-command="underline" title="Underline (Ctrl+U)"><u>U</u></button>
          <button class="tool-button text-tool" data-command="strikeThrough" title="Strikethrough"><s>S</s></button>
          <button class="tool-button text-tool" data-command="code" title="Inline code">&lt;&gt;</button>
        </div><span class="tool-divider"></span>
        <div class="toolbar-group">
          <button class="tool-button" data-command="insertUnorderedList" title="Bulleted list">☷</button>
          <button class="tool-button" data-command="insertOrderedList" title="Numbered list">1.</button>
          <button class="tool-button" data-command="quote" title="Block quote">❞</button>
          <button class="tool-button" data-command="link" title="Insert link">↗</button>
          <button class="tool-button" data-command="image" title="Insert image">▧</button>
          <button class="tool-button" data-command="table" title="Insert table">▦</button>
        </div>
        <div class="toolbar-spacer"></div>
        <div class="mode-switch" role="group" aria-label="Editing mode"><button data-mode="interactive" class="active">Interactive</button><button data-mode="source">Source</button><button data-mode="split">Split</button></div>
      </div>
      <main class="workspace" id="workspace">
        <aside class="sidebar" id="sidebar">
          <div class="sidebar-heading"><span>DOCUMENT</span><button class="quiet-button" id="collapse-sidebar" title="Collapse sidebar">‹</button></div>
          <section class="metadata-panel sidebar-accordion" data-sidebar-section="metadata">
            <div class="panel-title"><button class="panel-toggle" type="button" data-sidebar-toggle="metadata" aria-expanded="true" aria-controls="metadata-body"><span class="panel-chevron" aria-hidden="true">▾</span><span>Metadata</span></button><button class="quiet-button" id="metadata-advanced" title="Edit raw YAML metadata">YAML</button></div>
            <div class="sidebar-panel-body" id="metadata-body">
              <label>Title<input id="meta-title" placeholder="Document title" /></label>
              <label>Subtitle<input id="meta-subtitle" placeholder="Document subtitle" /></label>
              <label>Author<input id="meta-author" placeholder="Author name" /></label>
              <label>Date<input id="meta-date" placeholder="Date" /></label>
            </div>
          </section>
          <section class="outline-panel sidebar-accordion" data-sidebar-section="outline"><div class="panel-title"><button class="panel-toggle" type="button" data-sidebar-toggle="outline" aria-expanded="true" aria-controls="outline-body"><span class="panel-chevron" aria-hidden="true">▾</span><span>Outline</span></button><span class="muted-count" id="outline-count">0</span></div><div class="sidebar-panel-body" id="outline-body"><div id="outline" class="outline-list"><div class="empty-outline">Headings appear here</div></div></div></section>
          <div class="sidebar-bottom"><button class="sidebar-action" id="issues-open">◉ <span>Document issues</span><span class="issue-count" id="issue-count">0</span></button></div>
        </aside>
        <section class="editor-stage">
          <div class="editor-scroll" id="editor-scroll">
            <div class="editor-page" id="editor-page">
              <div class="editor-pane interactive-pane" id="interactive-pane"><div class="document-canvas" id="document-canvas" contenteditable="true" spellcheck="true" aria-label="WYSIWYG document editor"></div></div>
              <div class="editor-pane source-pane" id="source-pane"><div class="source-gutter" id="source-gutter">1</div><textarea id="source-editor" spellcheck="false" aria-label="Pandoc Markdown source editor" autocapitalize="off" autocomplete="off" autocorrect="off"></textarea></div>
            </div>
          </div>
          <div class="welcome-screen" id="welcome-screen" hidden>
            <div class="welcome-symbol">P</div><h1>Pandoc Markdown Editor</h1><p>A focused workspace for Pandoc Markdown.</p>
            <div class="welcome-actions"><button class="primary-button" id="welcome-new">New document</button><button class="secondary-button" id="welcome-open">Open file</button><button class="secondary-button" id="welcome-url">Open URL</button><button class="secondary-button" id="welcome-paste">Enter Markdown</button></div>
            <div class="welcome-footnote">Documents are stored locally in this browser. No account or cloud service is used.</div>
          </div>
          <div class="findbar" id="findbar" hidden><input id="find-input" placeholder="Find in document" /><input id="replace-input" placeholder="Replace with" hidden/><label class="find-option"><input type="checkbox" id="find-case"> Aa</label><button id="find-prev" title="Previous">↑</button><button id="find-next" title="Next">↓</button><button id="find-replace" hidden>Replace</button><button id="find-replace-all" hidden>All</button><span id="find-count">0 results</span><button id="find-close" title="Close">×</button></div>
        </section>
      </main>
      <footer class="statusbar"><div class="status-left"><span class="status-dot" id="save-dot"></span><span id="save-status">Ready</span><span class="status-separator">·</span><span id="document-status">No document</span></div><div class="status-right"><span id="word-count">0 words</span><span class="status-separator">·</span><span id="mode-status">Interactive</span><span class="status-separator">·</span><button class="status-button" id="storage-status">Browser storage</button></div></footer>
    </div>`;
}

const menuItems = {
  File: [
    ['New Document', 'new'], ['Open File', 'open'], ['Open URL', 'url'], ['divider'], ['Download Markdown', 'download'], ['Export Document…', 'export-document'], ['Close Document', 'close']
  ],
  Edit: [['Undo', 'undo'], ['Redo', 'redo'], ['divider'], ['Metadata', 'metadata'], ['Find', 'find'], ['Find and Replace', 'replace'], ['Select All', 'selectall']],
  View: [['Interactive Mode', 'mode-interactive'], ['Source Mode', 'mode-source'], ['Side-by-Side Mode', 'mode-split'], ['divider'], ['Toggle Sidebar', 'sidebar'], ['Focus Mode', 'focus']],
  Insert: [['Link', 'link'], ['Image', 'image'], ['Code Block', 'codeblock'], ['Table', 'table'], ['Horizontal Rule', 'hr'], ['divider'], ['Citation', 'citation'], ['Footnote', 'footnote'], ['Math', 'math']],
  Format: [['Bold', 'bold'], ['Italic', 'italic'], ['Underline', 'underline'], ['Strikethrough', 'strikeThrough'], ['Inline Code', 'code'], ['Block Quote', 'quote']],
  Tools: [['Convert All Images to Base64', 'convert-images'], ['Issues and Compatibility', 'issues'], ['Export Recovery Backup', 'backup-export'], ['Import Recovery Backup', 'backup-import']],
  Help: [['Keyboard Shortcuts', 'shortcuts'], ['About Pandoc Markdown Editor', 'about']],
  Settings: [['Preferences', 'preferences'], ['Export Settings', 'settings-export'], ['Import Settings', 'settings-import'], ['Backup & Restore', 'backup-settings']]
};

function renderMenu(name) {
  const popover = $('#menu-popover');
  const trigger = $(`.menu-trigger[data-menu="${name}"]`);
  if (!trigger) return;
  if (!popover.hidden && popover.dataset.menu === name) { popover.hidden = true; return; }
  popover.dataset.menu = name;
  popover.innerHTML = (menuItems[name] || []).map(item => item[0] === 'divider' ? '<div class="menu-divider"></div>' : `<button class="menu-item" data-action="${item[1]}">${escapeHtml(item[0])}</button>`).join('');
  const topbar = $('.topbar').getBoundingClientRect();
  const rect = trigger.getBoundingClientRect();
  popover.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - 250))}px`;
  popover.style.top = `${topbar.bottom + 4}px`;
  popover.hidden = false;
}

function renderTabs() {
  $('#tabs').innerHTML = state.documents.map(doc => `<button class="document-tab ${doc.id === state.activeId ? 'active' : ''}" data-id="${doc.id}" title="${escapeHtml(doc.filename)}"><span class="tab-title">${escapeHtml(doc.title || 'Untitled')}</span>${doc.dirty ? '<span class="dirty-indicator">●</span>' : ''}<span class="tab-close" data-close="${doc.id}" title="Close document">×</span></button>`).join('');
}

function setStatus(message, kind = 'normal') {
  $('#save-status').textContent = message;
  $('#save-dot').className = `status-dot ${kind}`;
}

function renderMetadata() {
  const doc = currentDoc();
  const fields = doc ? readCommonMetadata(splitFrontmatter(doc.content).yaml) : { title: '', subtitle: '', author: '', date: '' };
  $('#meta-title').value = fields.title;
  $('#meta-subtitle').value = fields.subtitle;
  $('#meta-author').value = fields.author;
  $('#meta-date').value = fields.date;
  ['meta-title','meta-subtitle','meta-author','meta-date'].forEach(id => { $(`#${id}`).disabled = !doc; });
}


function renderSidebarSections() {
  for (const section of ['metadata', 'outline']) {
    const collapsed = Boolean(state.sidebarSections[section]);
    const panel = $(`[data-sidebar-section="${section}"]`);
    const body = $(`#${section}-body`);
    const button = $(`[data-sidebar-toggle="${section}"]`);
    if (!panel || !body || !button) continue;
    panel.classList.toggle('collapsed', collapsed);
    body.hidden = collapsed;
    button.setAttribute('aria-expanded', String(!collapsed));
    const chevron = $('.panel-chevron', button);
    if (chevron) chevron.textContent = collapsed ? '▸' : '▾';
    button.title = `${collapsed ? 'Expand' : 'Collapse'} ${section}`;
  }
}

function toggleSidebarSection(section) {
  if (!Object.hasOwn(state.sidebarSections, section)) return;
  state.sidebarSections[section] = !state.sidebarSections[section];
  renderSidebarSections();
}

function renderOutline() {
  const preview = document.createElement('div');
  preview.innerHTML = markdownToHtml(currentDoc()?.content || '');
  const headings = [...preview.querySelectorAll('h1,h2,h3,h4,h5,h6')];
  $('#outline-count').textContent = String(headings.length);
  $('#outline').innerHTML = headings.length ? headings.map((heading, index) => `<button class="outline-item level-${heading.tagName[1]}" data-heading-index="${index}"><span class="outline-marker">${heading.tagName[1]}</span><span>${escapeHtml(heading.textContent || 'Untitled heading')}</span></button>`).join('') : '<div class="empty-outline">Headings appear here</div>';
}

function navigateToHeading(index) {
  const doc = currentDoc(); if (!doc) return;
  if (state.mode === 'source') {
    const headings = [...doc.content.matchAll(/^#{1,6}\s+.*$/gm)];
    const match = headings[index]; if (!match) return;
    const source = $('#source-editor'); source.focus(); source.setSelectionRange(match.index, match.index + match[0].length);
    const before = doc.content.slice(0, match.index).split('\n').length - 1;
    source.scrollTop = Math.max(0, before * 19 - 60);
    return;
  }
  $('#document-canvas').querySelectorAll('h1,h2,h3,h4,h5,h6')[index]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function renderIssues() {
  const doc = currentDoc();
  const issues = doc ? findUnsupportedConstructs(doc.content) : [];
  if (doc) {
    const known = new Set([...(doc.citationLibrary || []).map(ref => ref.id), ...parseCslYaml(splitFrontmatter(doc.content).yaml).map(ref => ref.id)]);
    for (const id of citedReferenceIds(splitFrontmatter(doc.content).body)) if (!known.has(id)) issues.push(`Citation @${id} has no matching CSL reference in this document or its temporary library.`);
  }
  $('#issue-count').textContent = String(issues.length);
  $('#issue-count').classList.toggle('has-issues', issues.length > 0);
  return issues;
}

function renderDocument({ focus = false } = {}) {
  const doc = currentDoc();
  const welcome = $('#welcome-screen');
  const page = $('#editor-page');
  if (!doc) {
    welcome.hidden = false; page.hidden = true;
    $('#editor-scroll').hidden = true;
    $('#document-status').textContent = 'No document';
    $('#word-count').textContent = '0 words';
    renderMetadata(); renderOutline(); renderTabs(); renderIssues();
    return;
  }
  welcome.hidden = true; page.hidden = false; $('#editor-scroll').hidden = false;
  const { body } = splitFrontmatter(doc.content);
  const canvas = $('#document-canvas');
  const source = $('#source-editor');
  if (focus || state.mode === 'interactive' || state.mode === 'split') {
    canvas.innerHTML = markdownToHtml(doc.content);
    void renderMathNodes(canvas);
    decorateCitationNodes(canvas, doc);
    appendCitationBibliography(canvas, doc);
  }
  if (focus || state.mode === 'source' || state.mode === 'split') source.value = doc.content;
  $('#interactive-pane').hidden = state.mode === 'source';
  $('#source-pane').hidden = state.mode === 'interactive';
  $('#editor-page').classList.toggle('split-layout', state.mode === 'split');
  $('#editor-page').classList.toggle('source-layout', state.mode === 'source');
  $$('.mode-switch button').forEach(button => button.classList.toggle('active', button.dataset.mode === state.mode));
  $('#mode-status').textContent = state.mode === 'split' ? 'Side-by-Side' : state.mode[0].toUpperCase() + state.mode.slice(1);
  $('#document-status').textContent = doc.dirty ? `${doc.filename} · Modified` : doc.filename;
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  $('#word-count').textContent = `${words.toLocaleString()} words`;
  renderTabs(); renderMetadata(); renderOutline(); renderSidebarSections(); renderIssues();
  updateSourceGutter();
  $('#document-canvas').spellcheck = Boolean(state.settings.spellcheck);
  setTimeout(() => { if (state.mode === 'interactive' && focus) canvas.focus(); syncBlockStyleToolbar(); }, 0);
}

function updateSourceGutter() {
  const source = $('#source-editor');
  const count = Math.max(1, source.value.split('\n').length);
  $('#source-gutter').textContent = Array.from({ length: count }, (_, i) => i + 1).join('\n');
}

function scheduleAutosave() {
  clearTimeout(state.autosaveTimer);
  setStatus('Unsaved changes', 'pending');
  state.autosaveTimer = setTimeout(saveRecovery, state.settings.autosaveDelay);
}

function getSessionSnapshot() {
  return { documents: state.documents, activeId: state.activeId, mode: state.mode, savedAt: new Date().toISOString(), sessionVersion: 1 };
}

async function saveRecovery() {
  if (state.autosaveInProgress || !state.documents.length) return;
  state.autosaveInProgress = true;
  try {
    await saveSession(getSessionSnapshot());
    state.lastSavedAt = new Date();
    setStatus('Recovery saved in this browser', 'saved');
    const estimate = await getStorageEstimate();
    if (estimate?.quota && estimate.usage / estimate.quota > 0.9) setStatus('Browser storage is nearly full', 'warning');
  } catch (error) {
    state.storageAvailable = false;
    setStatus('Recovery storage unavailable', 'warning');
    showToast(`Recovery save failed: ${error.message}`, 'warning');
  } finally {
    state.autosaveInProgress = false;
  }
}

function updateDocumentContent(doc, content, { coalesce = true, downloaded = false } = {}) {
  if (!doc || content === doc.content) return;
  doc.content = content;
  doc.history = pushHistory(doc.history || createHistory(content), content, { coalesce });
  doc.dirty = downloaded ? false : true;
  const metadata = readCommonMetadata(splitFrontmatter(content).yaml);
  doc.title = metadata.title || doc.filename.replace(/\.(md|markdown|txt)$/i, '') || 'Untitled';
  renderTabs();
  $('#document-status').textContent = doc.dirty ? `${doc.filename} · Modified` : doc.filename;
  $('#word-count').textContent = `${splitFrontmatter(content).body.trim().split(/\s+/).filter(Boolean).length} words`;
  renderOutline(); renderIssues(); scheduleAutosave();
}

function syncEditorsFromContent({ source = true, visual = true } = {}) {
  const doc = currentDoc();
  if (!doc) return;
  if (source && state.mode !== 'interactive') $('#source-editor').value = doc.content;
  if (visual && state.mode !== 'source') $('#document-canvas').innerHTML = markdownToHtml(doc.content);
  updateSourceGutter(); renderOutline(); renderIssues();
}

function newDocument(content = '', filename = 'untitled.md') {
  const doc = makeDocument(content, filename);
  state.documents.push(doc); state.activeId = doc.id; state.mode = 'interactive';
  renderDocument({ focus: true }); scheduleAutosave();
}

function activateDocument(id) {
  if (!state.documents.some(doc => doc.id === id)) return;
  state.activeId = id;
  renderDocument({ focus: true });
}

function synchronizeCitedReferences(doc) {
  if (!doc) return;
  const { yaml, body } = splitFrontmatter(doc.content);
  const library = new Map([...parseCslYaml(yaml), ...(doc.citationLibrary || [])].map(ref => [ref.id, ref]));
  const nextYaml = embedCitedReferences(yaml, body, library);
  const next = combineFrontmatter(nextYaml, body);
  if (next !== doc.content) updateDocumentContent(doc, next, { coalesce: false });
}

function markdownDownload(doc = currentDoc()) {
  if (!doc) return;
  synchronizeCitedReferences(doc);
  const meta = readCommonMetadata(splitFrontmatter(doc.content).yaml);
  const filename = safeFilename(meta.title || doc.filename || 'untitled.md');
  downloadBlob(new Blob([doc.content], { type: 'text/markdown;charset=utf-8' }), filename);
  doc.filename = filename; doc.dirty = false; doc.lastDownloadedAt = new Date().toISOString();
  renderTabs(); renderDocument();
  showToast(`Downloaded ${filename}`);
  scheduleAutosave();
}


function openExportDialog() {
  const doc = currentDoc();
  if (!doc) {
    showToast('Open or create a document before exporting.', 'warning');
    return;
  }
  const optionsMarkup = PANDOC_EXPORT_FORMAT_GROUPS.map(group => `
    <optgroup label="${escapeHtml(group.label)}">
      ${group.formats.map(format => `<option value="${escapeHtml(format.id)}" ${format.id === 'docx' ? 'selected' : ''}>${escapeHtml(format.label)}</option>`).join('')}
    </optgroup>`).join('');
  const defaultFormat = getPandocExportFormat('docx');
  const defaultFilename = createPandocExportFilename(doc.title || doc.filename || 'document', defaultFormat);

  dialog.className = 'app-dialog export-dialog';
  dialog.innerHTML = `<div class="dialog-head"><h2>Export Document</h2><button type="button" class="dialog-close" id="export-close" aria-label="Close">×</button></div>
    <div class="dialog-content export-dialog-content">
      <p>Convert the current Pandoc Markdown document using Pandoc WebAssembly in this browser. Your document is not uploaded to a conversion service.</p>
      <label class="export-field">File type<select id="export-format">${optionsMarkup}</select></label>
      <label class="export-field">Download filename<input id="export-filename" value="${escapeHtml(defaultFilename)}" spellcheck="false" autocomplete="off"></label>
      <p class="muted-copy">PDF is not available because browser-based Pandoc cannot run external PDF engines. The first export loads the Pandoc engine; after it has loaded, the engine can be reused for later exports.</p>
      <p class="export-status" id="export-status" role="status" aria-live="polite"></p>
    </div>
    <div class="dialog-actions"><button type="button" class="secondary-button" id="export-cancel">Cancel</button><button type="button" class="primary-button" id="export-run">Export</button></div>`;
  dialog.showModal();

  const formatSelect = $('#export-format');
  const filenameInput = $('#export-filename');
  const exportButton = $('#export-run');
  const status = $('#export-status');
  const closeDialog = () => { if (dialog.open) dialog.close('cancel'); };
  let completedExport = null;
  $('#export-close').addEventListener('click', closeDialog);
  $('#export-cancel').addEventListener('click', closeDialog);
  formatSelect.addEventListener('change', () => {
    const format = getPandocExportFormat(formatSelect.value);
    if (!format) return;
    filenameInput.value = createPandocExportFilename(filenameInput.value, format);
  });
  exportButton.addEventListener('click', async () => {
    // Start the download from a fresh user click. Browsers can reject a
    // programmatic download after a lengthy asynchronous WASM conversion.
    if (completedExport) {
      downloadBlob(completedExport.blob, completedExport.filename);
      const { filename, warnings } = completedExport;
      dialog.close('exported');
      showToast(warnings.length ? `Exported ${filename} with warnings.` : `Exported ${filename}`, warnings.length ? 'warning' : 'normal');
      if (warnings.length) console.warn('Pandoc export warnings:', warnings);
      completedExport = null;
      return;
    }

    const active = currentDoc();
    if (!active || active.id !== doc.id) {
      status.textContent = 'The active document changed. Close this dialog and try again.';
      return;
    }
    const format = getPandocExportFormat(formatSelect.value);
    if (!format) {
      status.textContent = 'Choose a supported export format.';
      return;
    }
    const filename = createPandocExportFilename(filenameInput.value, format);
    filenameInput.value = filename;
    exportButton.disabled = true;
    formatSelect.disabled = true;
    filenameInput.disabled = true;
    exportButton.textContent = 'Converting…';
    status.textContent = 'Loading Pandoc and converting the document locally…';

    try {
      synchronizeCitedReferences(active);
      const options = createPandocExportOptions(format, filename);
      const { convertPandocMarkdown } = await import('./core/pandoc-export.js');
      const result = await convertPandocMarkdown(active.content, options, {});
      const output = result?.files?.[filename];
      const blob = output instanceof Blob
        ? output
        : (output != null ? new Blob([output], { type: format.mimeType }) : null);
      const fallback = result?.stdout ? new Blob([result.stdout], { type: format.mimeType }) : null;
      const finalBlob = blob ?? fallback;
      const resultWarnings = Array.isArray(result?.warnings) ? result.warnings : [];
      if (!finalBlob) {
        const detail = [result?.stderr, ...resultWarnings.map(warning => warning?.message || String(warning))].filter(Boolean).join('\n');
        throw new Error(detail || 'Pandoc did not produce an output file.');
      }
      const warnings = [...resultWarnings.map(warning => warning?.message || String(warning)), ...(result?.stderr ? [result.stderr.trim()] : [])].filter(Boolean);
      completedExport = { blob: new Blob([finalBlob], { type: format.mimeType }), filename, warnings };
      status.textContent = warnings.length
        ? `Conversion complete with warnings. Review the messages, then select Download file.\n${warnings.join('\n')}`
        : 'Conversion complete. Select Download file to save your export.';
      exportButton.disabled = false;
      exportButton.textContent = 'Download file';
    } catch (error) {
      console.error('Pandoc export failed:', error);
      status.textContent = `Export failed: ${error.message || 'Unknown Pandoc error'}`;
      exportButton.disabled = false;
      formatSelect.disabled = false;
      filenameInput.disabled = false;
      exportButton.textContent = 'Try again';
    }
  });
}

async function closeDocument(id = state.activeId) {
  const doc = state.documents.find(item => item.id === id);
  if (!doc) return;
  if (doc.dirty) {
    const choice = await askChoice('Close this document?', `“${doc.title}” has changes since its last Markdown download.`, [
      ['Download Markdown and Close', 'download'], ['Close Without Downloading', 'discard'], ['Cancel', 'cancel']
    ]);
    if (choice === 'cancel') return;
    if (choice === 'download') markdownDownload(doc);
  }
  state.documents = state.documents.filter(item => item.id !== id);
  if (state.activeId === id) state.activeId = state.documents.at(-1)?.id || null;
  if (!state.documents.length) {
    await clearSession().catch(() => {});
  } else scheduleAutosave();
  renderDocument({ focus: true });
}

function setMode(mode) {
  if (!['interactive', 'source', 'split'].includes(mode)) return;
  if (state.mode === 'source' && mode !== 'source') synchronizeCitedReferences(currentDoc());
  state.mode = mode;
  renderDocument({ focus: true });
}

function executeCommand(command) {
  const canvas = $('#document-canvas');
  if (state.mode === 'source') $('#source-editor').focus(); else canvas.focus();
  const commands = { bold: 'bold', italic: 'italic', underline: 'underline', strikeThrough: 'strikeThrough', insertUnorderedList: 'insertUnorderedList', insertOrderedList: 'insertOrderedList' };
  if (commands[command]) document.execCommand(commands[command], false);
  else if (command === 'undo') undo();
  else if (command === 'redo') redo();
  else if (command === 'quote') document.execCommand('formatBlock', false, 'blockquote');
  else if (command === 'code') wrapSelectionInCode();
  else if (command === 'link') insertLink();
  else if (command === 'image') imageInput.click();
  else if (command === 'table') insertTable();
  else if (command === 'hr') { document.execCommand('insertHTML', false, '<hr>'); }
  setTimeout(readVisualEditor, 0);
}

function editableBlockForSelection(canvas, node) {
  const blockTags = new Set(['P', 'DIV', 'LI', 'TD', 'TH', 'BLOCKQUOTE', 'PRE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6']);
  for (let current = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    current && current !== canvas; current = current.parentElement) {
    if (blockTags.has(current.tagName)) return current;
  }
  return canvas;
}

/** Keep the block-style dropdown in sync with the block containing the caret. */
function syncBlockStyleToolbar({ resetIfOutside = false } = {}) {
  const select = $('#block-style');
  const canvas = $('#document-canvas');
  const selection = window.getSelection();
  if (!select || !canvas) return false;
  if (!selection?.rangeCount || !selection.anchorNode || !canvas.contains(selection.anchorNode)) {
    // A browser may briefly expose a detached/outside selection when Enter
    // moves the caret from a heading into the following paragraph. Reset only
    // when the editor itself owns focus, not when the user is using the toolbar.
    if (resetIfOutside && document.activeElement === canvas) select.value = 'p';
    return false;
  }
  const block = editableBlockForSelection(canvas, selection.anchorNode);
  const value = blockStyleValueFromTagName(block?.tagName || '');
  if (select.value !== value) select.value = value;
  return true;
}

function textPointAtOffset(root, offset) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let remaining = Math.max(0, offset);
  let last = null;
  let node;
  while ((node = walker.nextNode())) {
    last = node;
    if (remaining <= node.nodeValue.length) return { node, offset: remaining };
    remaining -= node.nodeValue.length;
  }
  return last ? { node: last, offset: last.nodeValue.length } : { node: root, offset: 0 };
}

function setCaretAtTextOffset(root, offset) {
  const point = textPointAtOffset(root, offset);
  const range = document.createRange();
  range.setStart(point.node, point.offset);
  range.collapse(true);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

function textOffsetWithin(root, selection) {
  try {
    const range = document.createRange();
    range.selectNodeContents(root);
    range.setEnd(selection.anchorNode, selection.anchorOffset);
    return range.toString().length;
  } catch {
    return root.textContent?.length || 0;
  }
}

function renderInteractiveCanvasFromMarkdown(doc, caretOffset = null, inlineTagName = null) {
  const canvas = $('#document-canvas');
  const restoreFocus = caretOffset != null;
  if (restoreFocus) canvas.focus();
  canvas.innerHTML = markdownToHtml(doc.content);
  void renderMathNodes(canvas);
  decorateCitationNodes(canvas, doc);
  appendCitationBibliography(canvas, doc);
  if (caretOffset != null) {
    setCaretAtTextOffset(canvas, Math.max(0, Math.min(caretOffset, canvas.textContent.length)));
    if (inlineTagName) {
      const selection = window.getSelection();
      const anchor = selection?.anchorNode;
      const wrapper = anchor?.nodeType === Node.TEXT_NODE
        ? anchor.parentElement?.closest(inlineTagName)
        : anchor?.closest?.(inlineTagName);
      if (wrapper && canvas.contains(wrapper)) {
        const range = document.createRange();
        range.setStartAfter(wrapper);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
      }
    }
    syncBlockStyleToolbar({ resetIfOutside: true });
  }
}

function setCaretAtStart(element) {
  const range = document.createRange();
  range.selectNodeContents(element);
  range.collapse(true);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

function blockTextAroundCaret(block, selection) {
  const range = document.createRange();
  range.selectNodeContents(block);
  range.setEnd(selection.anchorNode, selection.anchorOffset);
  const before = range.toString();
  const fullText = block.textContent || '';
  return { before, after: fullText.slice(before.length) };
}

function replaceCurrentBlock(canvas, oldBlock, newBlock) {
  if (oldBlock === canvas) canvas.replaceChildren(newBlock);
  else oldBlock.replaceWith(newBlock);
}

function applyBlockMarkdownAutoformat(canvas, block, format) {
  let caretHost;
  if (format.kind === 'heading') {
    const heading = document.createElement(`h${format.level}`);
    heading.append(document.createElement('br'));
    replaceCurrentBlock(canvas, block, heading);
    caretHost = heading;
  } else if (format.kind === 'unordered-list' || format.kind === 'ordered-list') {
    const list = document.createElement(format.kind === 'ordered-list' ? 'ol' : 'ul');
    const item = document.createElement('li');
    item.append(document.createElement('br'));
    list.append(item);
    replaceCurrentBlock(canvas, block, list);
    caretHost = item;
  } else {
    const quote = document.createElement('blockquote');
    const paragraph = document.createElement('p');
    paragraph.append(document.createElement('br'));
    quote.append(paragraph);
    replaceCurrentBlock(canvas, block, quote);
    caretHost = paragraph;
  }
  setCaretAtStart(caretHost);
  syncBlockStyleToolbar();
  return caretHost;
}

function applyInlineMarkdownAutoformat(block, format) {
  const start = textPointAtOffset(block, format.start);
  const end = textPointAtOffset(block, format.end);
  const range = document.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  range.deleteContents();
  const wrapper = document.createElement(format.tagName);
  wrapper.textContent = format.content;
  range.insertNode(wrapper);
  setCaretAtTextOffset(block, format.caretOffset);
}

/**
 * Convert shortcuts before the browser inserts the final delimiter. This
 * keeps the caret range stable across contenteditable implementations, which
 * may otherwise expose a stale or element-based selection during `input`.
 */
function handleVisualEditorBeforeInput(event) {
  const doc = currentDoc();
  const canvas = $('#document-canvas');
  if (!doc || state.mode === 'source' || !state.settings.automaticMarkdown) return false;
  if (event.inputType !== 'insertText' || typeof event.data !== 'string' || event.data.length !== 1) return false;

  const selection = window.getSelection();
  if (!selection?.rangeCount || !selection.isCollapsed || !canvas.contains(selection.anchorNode)) return false;
  const block = editableBlockForSelection(canvas, selection.anchorNode);
  const { before, after } = blockTextAroundCaret(block, selection);
  const prospectiveText = before + event.data;

  if (event.data === ' ' && (block === canvas || ['P', 'DIV'].includes(block.tagName))) {
    const blockFormat = matchBlockMarkdownAutoformat(prospectiveText, after);
    if (blockFormat) {
      event.preventDefault();
      const literal = serializeVisualContent(doc);
      const { yaml, body } = splitFrontmatter(literal);
      const prefix = before.trim();
      const checkpoint = body.endsWith(prefix) ? combineFrontmatter(yaml, `${body} `) : literal;
      updateDocumentContent(doc, checkpoint, { coalesce: true });
      state.pendingBlockAutoformat = { docId: doc.id, node: applyBlockMarkdownAutoformat(canvas, block, blockFormat) };
      if (state.mode === 'split') $('#source-editor').value = doc.content;
      updateSourceGutter();
      return true;
    }
  }

  const inlineFormat = matchInlineMarkdownAutoformat(prospectiveText);
  if (!inlineFormat || !['P', 'DIV', 'LI', 'TD', 'TH', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6'].includes(block.tagName)) return false;

  event.preventDefault();
  const globalCaretOffset = textOffsetWithin(canvas, selection);
  const start = textPointAtOffset(block, inlineFormat.start);
  // The closing marker may be partly or fully present in `before` (for
  // multi-character markers and the optional trailing-space path). Replace
  // every character already typed; the prevented character is not in the DOM.
  const markerCharacter = before.match(/[*_~`]+$/)?.[0] || '';
  const presentClosingCharacters = Math.min(inlineFormat.markerLength, markerCharacter.length);
  const end = textPointAtOffset(block, before.length);
  const range = document.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  range.deleteContents();
  const wrapper = document.createElement(inlineFormat.tagName);
  wrapper.textContent = inlineFormat.content;
  range.insertNode(wrapper);

  let insertedSpace = 0;
  if (event.data === ' ') {
    const space = document.createTextNode(' ');
    wrapper.parentNode.insertBefore(space, wrapper.nextSibling);
    insertedSpace = 1;
  }
  const caretOffset = Math.max(0, globalCaretOffset - inlineFormat.markerLength - presentClosingCharacters + insertedSpace);
  readVisualEditor();
  // Always rebuild after a live conversion, including the beforeinput path.
  // This keeps the rendered surface identical to Source -> Interactive.
  renderInteractiveCanvasFromMarkdown(doc, caretOffset, inlineFormat.tagName);
  return true;
}

function serializeVisualContent(doc) {
  const body = htmlToMarkdown($('#document-canvas'));
  const { yaml } = splitFrontmatter(doc.content);
  const library = new Map([...parseCslYaml(yaml), ...(doc.citationLibrary || [])].map(ref => [ref.id, ref]));
  const nextYaml = embedCitedReferences(yaml, body, library);
  return combineFrontmatter(nextYaml, body);
}

function handleVisualEditorInput({ autoformatOnly = false } = {}) {
  const doc = currentDoc();
  const canvas = $('#document-canvas');
  if (!doc || state.mode === 'source') return;

  const pendingBlock = state.pendingBlockAutoformat?.docId === doc.id ? state.pendingBlockAutoformat.node : null;
  const activeSelection = window.getSelection();
  if (pendingBlock) {
    if (canvas.contains(pendingBlock) && pendingBlock.textContent?.trim() && activeSelection?.rangeCount && canvas.contains(activeSelection.anchorNode)) {
      const caretOffset = textOffsetWithin(canvas, activeSelection);
      state.pendingBlockAutoformat = null;
      readVisualEditor();
      renderInteractiveCanvasFromMarkdown(doc, caretOffset);
      return true;
    }
    if (!canvas.contains(pendingBlock) || !pendingBlock.isConnected || (activeSelection?.anchorNode && !pendingBlock.contains(activeSelection.anchorNode) && activeSelection.anchorNode !== pendingBlock)) {
      state.pendingBlockAutoformat = null;
    }
  }

  if (state.settings.automaticMarkdown) {
    const selection = window.getSelection();
    if (selection?.rangeCount && selection.isCollapsed && canvas.contains(selection.anchorNode)) {
      const block = editableBlockForSelection(canvas, selection.anchorNode);
      const { before, after } = blockTextAroundCaret(block, selection);
      const blockFormat = (block === canvas || ['P', 'DIV'].includes(block.tagName))
        ? matchBlockMarkdownAutoformat(before, after)
        : null;
      if (blockFormat) {
        const literal = serializeVisualContent(doc);
        const { yaml, body } = splitFrontmatter(literal);
        const prefix = before.trim();
        const checkpoint = body.endsWith(prefix) ? combineFrontmatter(yaml, `${body} `) : literal;
        updateDocumentContent(doc, checkpoint, { coalesce: true });
        state.pendingBlockAutoformat = { docId: doc.id, node: applyBlockMarkdownAutoformat(canvas, block, blockFormat) };
        // Keep the typed prefix as the undo/source checkpoint until the user
        // enters block text. Serializing an empty H1/Li/blockquote here would
        // otherwise collapse it to an empty Markdown line and remove the caret
        // host on an immediate render.
        if (state.mode === 'split') $('#source-editor').value = doc.content;
        updateSourceGutter();
        syncBlockStyleToolbar();
        return true;
      }

      const inlineFormat = matchInlineMarkdownAutoformat(before);
      if (inlineFormat && ['P', 'DIV', 'LI', 'TD', 'TH', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6'].includes(block.tagName)) {
        const globalCaretOffset = textOffsetWithin(canvas, selection);
        updateDocumentContent(doc, serializeVisualContent(doc), { coalesce: true });
        applyInlineMarkdownAutoformat(block, inlineFormat);
        readVisualEditor({ coalesce: false });
        const caretOffset = globalCaretOffset - inlineFormat.markerLength * 2;
        const inlineTagName = inlineFormat.tagName;
        // Rebuild the live canvas from the exact Markdown that was just saved.
        // This mirrors Source -> Interactive rendering and avoids stale or
        // browser-dependent contenteditable formatting state.
        renderInteractiveCanvasFromMarkdown(doc, caretOffset, inlineTagName);
        syncBlockStyleToolbar();
        return true;
      }
    }
  }
  if (autoformatOnly) return false;
  readVisualEditor();
  return false;
}

function readVisualEditor({ coalesce = true } = {}) {
  const doc = currentDoc();
  if (!doc || state.mode === 'source') return;
  const body = htmlToMarkdown($('#document-canvas'));
  const { yaml } = splitFrontmatter(doc.content);
  const library = new Map([...parseCslYaml(yaml), ...(doc.citationLibrary || [])].map(ref => [ref.id, ref]));
  const nextYaml = embedCitedReferences(yaml, body, library);
  const content = combineFrontmatter(nextYaml, body);
  if (content !== doc.content) updateDocumentContent(doc, content, { coalesce });
  if (state.mode === 'split') $('#source-editor').value = content;
  updateSourceGutter();
  syncBlockStyleToolbar({ resetIfOutside: true });
}

function readSourceEditor() {
  const doc = currentDoc();
  if (!doc || state.mode === 'interactive') return;
  updateDocumentContent(doc, $('#source-editor').value, { coalesce: true });
  $('#document-canvas').innerHTML = markdownToHtml(doc.content);
  updateSourceGutter(); renderOutline();
}

function undo() {
  const doc = currentDoc(); if (!doc?.history?.past?.length) return;
  doc.history = undoHistory(doc.history); doc.content = doc.history.present; doc.dirty = true;
  renderDocument({ focus: true }); scheduleAutosave();
}
function redo() {
  const doc = currentDoc(); if (!doc?.history?.future?.length) return;
  doc.history = redoHistory(doc.history); doc.content = doc.history.present; doc.dirty = true;
  renderDocument({ focus: true }); scheduleAutosave();
}

function wrapSelectionInCode() {
  if (state.mode !== 'source') { document.execCommand('insertHTML', false, `<code>${escapeHtml(getSelection().toString()) || 'code'}</code>`); return; }
  const input = $('#source-editor'); const start = input.selectionStart; const end = input.selectionEnd;
  input.setRangeText(`\`${input.value.slice(start, end) || 'code'}\``, start, end, 'select'); readSourceEditor();
}

async function insertLink() {
  const href = await askText('Insert link', 'URL or email address', 'https://');
  if (!href) return;
  if (state.mode === 'source') {
    const input = $('#source-editor'); const start = input.selectionStart; const end = input.selectionEnd;
    const label = input.value.slice(start, end) || href;
    input.setRangeText(`[${label}](${href})`, start, end, 'select'); readSourceEditor();
  } else {
    const label = getSelection()?.toString() || href;
    document.execCommand('insertHTML', false, `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`);
    readVisualEditor();
  }
}

function insertTable() {
  const html = '<table><tbody><tr><td>Header 1</td><td>Header 2</td></tr><tr><td>Cell</td><td>Cell</td></tr></tbody></table>';
  if (state.mode === 'source') {
    const input = $('#source-editor'); const at = input.selectionStart;
    input.setRangeText('\n| Header 1 | Header 2 |\n| --- | --- |\n| Cell | Cell |\n', at, input.selectionEnd, 'end'); readSourceEditor();
  } else { document.execCommand('insertHTML', false, html); readVisualEditor(); }
}

function insertCodeBlock() {
  if (state.mode === 'source') {
    const input = $('#source-editor'); const at = input.selectionStart; input.setRangeText('\n```\n\n```\n', at, input.selectionEnd, 'end'); readSourceEditor();
  } else { document.execCommand('insertHTML', false, '<pre data-language=""><code>Enter code here</code></pre>'); readVisualEditor(); }
}

function openDialog(title, html, actions = []) {
  dialog.className = 'app-dialog';
  dialog.innerHTML = `<form method="dialog"><div class="dialog-head"><h2>${escapeHtml(title)}</h2><button class="dialog-close" value="cancel" aria-label="Close">×</button></div><div class="dialog-content">${html}</div><div class="dialog-actions">${actions.map(action => `<button class="${action.primary ? 'primary-button' : 'secondary-button'}" value="${action.value}">${escapeHtml(action.label)}</button>`).join('')}</div></form>`;
  dialog.showModal();
  return new Promise(resolve => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue || 'cancel'), { once: true });
  });
}

function askChoice(title, message, choices) {
  return openDialog(title, `<p>${escapeHtml(message)}</p>`, choices.map(([label, value]) => ({ label, value, primary: value === 'download' || value === 'confirm' })));
}
function askText(title, label, placeholder = '') {
  dialog.className = 'app-dialog';
  dialog.innerHTML = `<form method="dialog"><div class="dialog-head"><h2>${escapeHtml(title)}</h2><button class="dialog-close" value="cancel">×</button></div><div class="dialog-content"><label class="dialog-label">${escapeHtml(label)}<input id="dialog-text" placeholder="${escapeHtml(placeholder)}" autofocus></label></div><div class="dialog-actions"><button class="secondary-button" value="cancel">Cancel</button><button class="primary-button" value="ok">Continue</button></div></form>`;
  dialog.showModal();
  return new Promise(resolve => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok' ? $('#dialog-text')?.value.trim() : null), { once: true });
    $('#dialog-text').focus();
  });
}

function showToast(message, type = 'normal') {
  let toast = $('#toast');
  if (!toast) { toast = document.createElement('div'); toast.id = 'toast'; toast.className = 'toast'; }
  // A native modal dialog is rendered in the browser's top layer, above every
  // ordinary body child regardless of z-index. Mount notifications inside the
  // active dialog so file-import feedback remains visible above the workspace.
  const host = dialog?.open ? dialog : document.body;
  if (toast.parentElement !== host) host.append(toast);
  toast.className = `toast ${type}`; toast.textContent = message; toast.classList.add('visible');
  clearTimeout(toast.hideTimer); toast.hideTimer = setTimeout(() => toast.classList.remove('visible'), 3000);
}

// Keep a notification visible if the modal closes before its display timeout.
dialog?.addEventListener('close', () => {
  const toast = $('#toast', dialog);
  if (toast) document.body.append(toast);
});

function captureInsertionTarget() {
  const source = $('#source-editor');
  if (state.mode === 'source' || (state.mode === 'split' && (state.activePane === 'source' || document.activeElement === source))) {
    return { pane: 'source', start: source.selectionStart, end: source.selectionEnd };
  }
  const canvas = $('#document-canvas');
  const selection = window.getSelection?.();
  let range = null;
  if (selection?.rangeCount && canvas.contains(selection.anchorNode)) range = selection.getRangeAt(0).cloneRange();
  if (!range) {
    range = document.createRange();
    range.selectNodeContents(canvas);
    range.collapse(false);
  }
  return { pane: 'visual', range };
}

function setYamlScalar(yaml, key, value) {
  const lines = String(yaml || '').split(/\r?\n/);
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const index = lines.findIndex(line => new RegExp(`^${escaped}\\s*:`).test(line));
  const next = `${key}: ${JSON.stringify(String(value))}`;
  if (index >= 0) lines[index] = next;
  else lines.push(next);
  return lines.join('\n').replace(/^\n+|\n+$/g, '');
}

function citationLibraryFor(doc) {
  const embedded = parseCslYaml(splitFrontmatter(doc.content).yaml);
  const map = new Map();
  for (const ref of embedded) map.set(ref.id, ref);
  for (const ref of doc.citationLibrary || []) map.set(ref.id, ref);
  return map;
}

function embedCitedReferences(yaml, body, library) {
  const rawBlocks = extractCslYamlBlocks(yaml);
  if (/^references\s*:/m.test(yaml) && !rawBlocks.size) return yaml; // Preserve an unsupported CSL YAML representation rather than deleting it.
  const map = new Map(parseCslYaml(yaml).map(ref => [ref.id, ref]));
  for (const [id, ref] of library) map.set(id, ref);
  const blocks = [];
  for (const id of citedReferenceIds(body)) {
    if (rawBlocks.has(id)) { blocks.push(rawBlocks.get(id)); continue; }
    const ref = map.get(id);
    if (ref) blocks.push(serializeCslYaml([ref]).split('\n').slice(1).join('\n'));
  }
  const replacement = blocks.length ? `references:\n${blocks.join('\n')}` : '';
  return replaceYamlTopLevelBlock(yaml, 'references', replacement);
}

function decorateCitationNodes(canvas, doc) {
  const refs = citationLibraryFor(doc);
  const ids = [...citedReferenceIds(splitFrontmatter(doc.content).body)];
  const indexById = new Map(ids.map((id, index) => [id, index + 1]));
  const previewStyle = doc.citationStyle || 'apa';
  const styleInfo = state.cslStyleCatalog.find(style => style.key === previewStyle);
  const numeric = styleInfo?.citationFormat === 'numeric' || /vancouver|ieee|nature|numeric/i.test(previewStyle);
  canvas.querySelectorAll('.pme-citation').forEach(node => {
    const source = decodeBase64Utf8(node.dataset.citation || '');
    const keys = citationKeys(source);
    const labels = keys.map(key => {
      const ref = refs.get(key);
      if (!ref) return `? ${key}`;
      if (numeric) return String(indexById.get(key) || 1);
      return citationPreview(ref, previewStyle, indexById.get(key) || 1).replace(/^\((.*)\)$/, '$1');
    });
    const label = labels.length ? (source.startsWith('[') ? `[${labels.join(numeric ? ', ' : '; ')}]` : labels.join(numeric ? ', ' : '; ')) : source;
    node.textContent = label;
    node.title = keys.map(key => refs.has(key) ? formatReferenceSummary(refs.get(key)) : `Unresolved reference: ${key}`).join('\n');
    node.classList.toggle('pme-citation-unresolved', keys.some(key => !refs.has(key)));
  });
}

function appendCitationBibliography(canvas, doc) {
  const refs = citationLibraryFor(doc);
  const ids = [...citedReferenceIds(splitFrontmatter(doc.content).body)];
  const cited = ids.map(id => refs.get(id)).filter(Boolean);
  if (!cited.length) return;
  const section = document.createElement('section');
  section.className = 'pme-citation-bibliography';
  section.dataset.generated = 'true';
  section.contentEditable = 'false';
  section.innerHTML = `<h2>References</h2>${cited.map(ref => `<div class="pme-bibliography-entry">${escapeHtml(formatReferenceSummary(ref))}</div>`).join('')}`;
  canvas.append(section);
}

function renderCitationReferenceList() {
  const list = $('#citation-reference-list');
  if (!list) return 0;
  const doc = currentDoc();
  const refs = doc ? [...citationLibraryFor(doc).values()] : [];
  const query = $('#citation-search')?.value || '';
  const visible = filterCitationReferences(refs, query);
  list.innerHTML = visible.length ? visible.map(ref => `<label class="citation-reference-option"><input type="checkbox" value="${escapeHtml(ref.id)}"><span><strong>${escapeHtml(ref.title || ref.id)}</strong><small>${escapeHtml(formatReferenceSummary(ref))}</small></span></label>`).join('') : '<p class="muted-copy citation-empty-results">No matching references. Check the search terms or import a BibTeX file to add sources.</p>'; 
  const status = $('#citation-search-status');
  if (status) status.textContent = query.trim() ? `Showing ${visible.length} of ${refs.length} reference(s)` : `${refs.length} reference(s) available`;
  for (const input of list.querySelectorAll('input[type="checkbox"]')) {
    input.checked = state.citationDialogSelected?.has(input.value) || false;
    input.addEventListener('change', () => {
      if (!state.citationDialogSelected) state.citationDialogSelected = new Set();
      if (input.checked) state.citationDialogSelected.add(input.value); else state.citationDialogSelected.delete(input.value);
    });
  }
  return visible.length;
}

function runCitationSearch({ focusFirst = false } = {}) {
  renderCitationReferenceList();
  if (focusFirst) {
    const firstResult = $('#citation-reference-list input[type="checkbox"]');
    if (firstResult) firstResult.focus();
    else $('#citation-search')?.focus();
  }
}

function citationBuildOptionsFromDialog() {
  return {
    prefix: $('#citation-prefix').value,
    locator: $('#citation-locator').value,
    suffix: $('#citation-suffix').value,
    suppressAuthor: $('#citation-suppress-author').checked,
    authorInText: $('#citation-author-in-text').checked
  };
}

function buildCitationSourceFromDialog() {
  const ids = [...(state.citationDialogSelected || [])];
  if (!ids.length) { showToast('Select at least one reference.', 'warning'); return; }
  $('#citation-source').value = buildPandocCitation(ids, citationBuildOptionsFromDialog());
  state.citationDialogSourceManuallyEdited = false;
  state.citationDialogSyntaxOptionsChanged = false;
}

function saveCitationDialog(existingNode = null) {
  const sourceField = $('#citation-source');
  const resolved = resolveCitationSourceForSave({
    source: sourceField?.value || '',
    originalSelection: state.citationDialogOriginalSelection,
    selectedReferences: [...(state.citationDialogSelected || [])],
    sourceManuallyEdited: state.citationDialogSourceManuallyEdited,
    syntaxOptionsChanged: state.citationDialogSyntaxOptionsChanged,
    buildOptions: citationBuildOptionsFromDialog()
  });
  if (resolved.regenerated && sourceField) sourceField.value = resolved.source;
  const source = resolved.source;
  if (!source || !citationKeys(source).length) {
    showToast('Select at least one reference or enter valid Pandoc citation syntax.', 'warning');
    return false;
  }

  const current = currentDoc();
  if (!current) return false;
  const style = $('#citation-style')?.value || 'apa';
  const url = $('#citation-csl-url')?.value.trim() || '';
  if (url) {
    try {
      const parsed = new URL(url);
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Only HTTP(S) CSL URLs are supported.');
    } catch (error) {
      showToast(error.message || 'Enter a valid HTTP(S) CSL URL.', 'warning');
      return false;
    }
  }

  if (existingNode) {
    const canvas = $('#document-canvas');
    if (!canvas.contains(existingNode)) {
      showToast('The citation is no longer in the current editor. Close this workspace and reopen the citation to update it.', 'warning');
      return false;
    }
    existingNode.dataset.citation = encodeBase64Utf8(source);
    const body = htmlToMarkdown(canvas);
    let nextYaml = splitFrontmatter(current.content).yaml;
    nextYaml = embedCitedReferences(nextYaml, body, citationLibraryFor(current));
    nextYaml = setYamlScalar(nextYaml, 'markdown_editor_csl_style', style);
    nextYaml = url ? setYamlScalar(nextYaml, 'csl', url) : replaceYamlTopLevelBlock(nextYaml, 'csl', '');
    updateDocumentContent(current, combineFrontmatter(nextYaml, body), { coalesce: false });
    current.citationStyle = style;
    renderDocument({ focus: true });
  } else {
    const inserted = applyEditorInsertion(source, `<span class="pme-citation" contenteditable="false" data-citation="${encodeBase64Utf8(source)}">${escapeHtml(source)}</span>`, body => body, { citationStyle: style, cslUrl: url, syncCitations: true, expectedCitationKeys: citationKeys(source) });
    if (!inserted) return false;
    current.citationStyle = style;
  }
  return true;
}

function openCitationManager(existingNode = null) {
  const doc = currentDoc();
  if (!doc) return;
  state.pendingInsertion = captureInsertionTarget();
  state.citationDialogEditing = existingNode;
  const existingSource = existingNode ? decodeBase64Utf8(existingNode.dataset.citation || '') : '';
  state.citationDialogSelected = new Set(citationKeys(existingSource));
  state.citationDialogOriginalSelection = [...state.citationDialogSelected];
  state.citationDialogSourceManuallyEdited = false;
  state.citationDialogSyntaxOptionsChanged = false;
  state.citationDialogStyle = doc.citationStyle || 'apa';
  const styleOptions = state.cslStyleCatalog.map(style => [style.key, style.title, style.group]);
  const yaml = splitFrontmatter(doc.content).yaml;
  const cslUrl = yaml.match(/^csl:\s*(.+)$/m)?.[1]?.trim().replace(/^['"]|['"]$/g, '') || '';
  dialog.innerHTML = `<div class="citation-dialog-form"><div class="dialog-head"><h2>${existingNode ? 'Edit citation' : 'Citation workspace'}</h2><button type="button" class="dialog-close" id="citation-close" aria-label="Close">×</button></div><div class="dialog-content citation-dialog-content">
    <div class="citation-workspace-toolbar"><p>References stay in this document's temporary local library. Only cited entries are embedded in the Markdown <code>references</code> metadata.</p><button type="button" class="secondary-button" id="citation-import">Import BibTeX</button></div>
    <div class="citation-search-row"><label class="dialog-label" for="citation-search">Search references<input id="citation-search" type="search" placeholder="Search by author, title, or citation key" autocomplete="off"></label><button type="button" class="secondary-button" id="citation-search-run">Search</button></div>
    <div class="citation-results" aria-label="Citation search results">
      <p id="citation-search-status" class="muted-copy citation-search-status" aria-live="polite"></p>
      <div id="citation-reference-list" class="citation-reference-list" role="group" aria-label="Matching references"></div>
    </div>
    <p class="muted-copy citation-selection-help">Select one or more references. Your selection is applied automatically when you insert or update; <strong>Use selected references</strong> previews the generated Pandoc syntax. You can also edit the syntax directly.</p>
    <details class="citation-options" open><summary>Citation details</summary><div class="citation-fields"><label class="dialog-label">Prefix<input id="citation-prefix" placeholder="e.g. see"></label><label class="dialog-label">Locator<input id="citation-locator" placeholder="e.g. pp. 12–15"></label><label class="dialog-label">Suffix<input id="citation-suffix" placeholder="e.g. and emphasis added"></label><label class="check-option"><input type="checkbox" id="citation-suppress-author"> Suppress author (-@key)</label><label class="check-option"><input type="checkbox" id="citation-author-in-text"> Author-in-text form</label></div><button type="button" class="secondary-button" id="citation-build">Use selected references</button></details>
    <label class="dialog-label">Pandoc citation syntax<textarea id="citation-source" class="citation-source-input" rows="2" spellcheck="false" placeholder="[@doe2024; @smith2022]">${escapeHtml(existingSource)}</textarea></label>
    <div class="citation-style-fields"><label class="dialog-label">Built-in CSL style<select id="citation-style">${styleOptions.map(([value,label,group]) => `<option value="${value}" ${value === state.citationDialogStyle ? 'selected' : ''}>${escapeHtml(label)} · ${escapeHtml(group)}</option>`).join('')}</select></label><label class="dialog-label">External CSL URL (optional)<input id="citation-csl-url" placeholder="https://example.com/style.csl" value="${escapeHtml(cslUrl)}"></label></div>
    <p class="muted-copy">The built-in CSL catalogue is bundled locally, but a citeproc engine is not yet bundled. The selected style is saved as editor metadata and currently drives only an approximate preview; it does not automatically set Pandoc's <code>csl:</code> field. Supply a resolvable CSL file path or URL in that field when converting with Pandoc.</p>
  </div><div class="dialog-actions"><button type="button" class="secondary-button" id="citation-cancel">Cancel</button><button type="button" class="primary-button" id="citation-submit">${existingNode ? 'Update Citation' : 'Insert Citation'}</button></div></div>`;
  renderCitationReferenceList();
  dialog.showModal();
  const workspace = $('.citation-dialog-form', dialog);
  const searchInput = $('#citation-search');
  const performSearch = () => runCitationSearch({ focusFirst: false });
  searchInput.addEventListener('input', performSearch);
  searchInput.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    // Handle Enter as a search action rather than allowing any implicit
    // keyboard submission to interfere with the open citation workspace.
    event.preventDefault();
    runCitationSearch({ focusFirst: true });
  });
  workspace.addEventListener('keydown', event => {
    if (event.key === 'Enter' && event.target !== searchInput && event.target.tagName !== 'TEXTAREA' && event.target.id !== 'citation-submit') event.preventDefault();
  });
  $('#citation-search-run').addEventListener('click', performSearch);
  $('#citation-close').addEventListener('click', () => dialog.close('cancel'));
  $('#citation-cancel').addEventListener('click', () => dialog.close('cancel'));
  $('#citation-import').addEventListener('click', () => citationInput.click());
  $('#citation-build').addEventListener('click', buildCitationSourceFromDialog);
  $('#citation-source').addEventListener('input', () => { state.citationDialogSourceManuallyEdited = true; });
  $('#citation-style').addEventListener('change', event => { state.citationDialogStyle = event.target.value; });
  ['citation-prefix', 'citation-locator', 'citation-suffix', 'citation-suppress-author', 'citation-author-in-text'].forEach(id => {
    const field = $(`#${id}`);
    field.addEventListener(field.type === 'checkbox' ? 'change' : 'input', () => { state.citationDialogSyntaxOptionsChanged = true; });
  });
  // This workspace is deliberately not a form: a native method=dialog
  // submission can close the modal without reliably running the save path.
  // Commit from the explicit button click, then close only after success.
  $('#citation-submit').addEventListener('click', () => {
    if (!saveCitationDialog(existingNode)) return;
    dialog.close('save');
    showToast(existingNode ? 'Citation updated.' : 'Citation inserted.');
  });
  dialog.addEventListener('close', () => {
    state.pendingInsertion = null;
    state.citationDialogEditing = null;
    state.citationDialogOriginalSelection = [];
    state.citationDialogSourceManuallyEdited = false;
    state.citationDialogSyntaxOptionsChanged = false;
  }, { once: true });
}

async function importCitationFile() {
  const file = citationInput.files?.[0];
  citationInput.value = '';
  const doc = currentDoc();
  if (!file || !doc) return;
  try {
    const incoming = parseBibTeX(await file.text());
    const library = citationLibraryFor(doc);
    let added = 0; let duplicates = 0; let renamed = 0;
    for (const ref of incoming) {
      const existing = library.get(ref.id);
      if (!existing) { library.set(ref.id, ref); added++; continue; }
      if (JSON.stringify(existing) === JSON.stringify(ref)) { duplicates++; continue; }
      let index = 2; let id = `${ref.id}_${index}`;
      while (library.has(id)) id = `${ref.id}_${++index}`;
      library.set(id, { ...ref, id }); added++; renamed++;
    }
    doc.citationLibrary = [...library.values()];
    scheduleAutosave();
    renderCitationReferenceList();
    showToast(`Imported ${added} reference(s); ${duplicates} exact duplicate(s) skipped${renamed ? `; ${renamed} conflicting key(s) renamed` : ''}.`);
  } catch (error) { showToast(`Could not import BibTeX: ${error.message}`, 'warning'); }
}

function insertHtmlAtCanvasRange(canvas, savedRange, html) {
  let range = savedRange?.cloneRange?.() || null;
  if (!range || !canvas.contains(range.startContainer)) {
    range = document.createRange();
    range.selectNodeContents(canvas);
    range.collapse(false);
  }
  let fragment;
  try {
    fragment = range.createContextualFragment(html);
  } catch {
    const template = document.createElement('template');
    template.innerHTML = html;
    fragment = template.content;
  }
  if (!fragment?.childNodes?.length) return false;
  canvas.focus();
  const selection = window.getSelection?.();
  return insertFragmentAtRange(canvas, range, fragment, selection, () => document.createRange());
}

function applyEditorInsertion(markdown, html, transformBody = body => body, options = {}) {
  const doc = currentDoc(); if (!doc) return;
  const target = state.pendingInsertion || captureInsertionTarget();
  const { yaml: originalYaml } = splitFrontmatter(doc.content);
  let yaml = originalYaml;
  let body;
  if (target.pane === 'source') {
    const input = $('#source-editor');
    const start = Math.max(0, Math.min(target.start ?? input.selectionStart, doc.content.length));
    const end = Math.max(start, Math.min(target.end ?? input.selectionEnd, doc.content.length));
    const originalBody = splitFrontmatter(doc.content).body;
    const updated = doc.content.slice(0, start) + markdown + doc.content.slice(end);
    body = splitFrontmatter(updated).body;
    body = transformBody(body);
    if (options.expectedCitationKeys?.length && !citationInsertionWasSerialized(originalBody, body, markdown)) {
      showToast(`The citation could not be inserted into the source document (${options.expectedCitationKeys.map(key => `@${key}`).join(', ')}). Check the editor selection and try again.`, 'warning');
      return false;
    }
    if (options.citationStyle) yaml = setYamlScalar(yaml, 'markdown_editor_csl_style', options.citationStyle);
    if (options.cslUrl !== undefined) yaml = options.cslUrl ? setYamlScalar(yaml, 'csl', options.cslUrl) : replaceYamlTopLevelBlock(yaml, 'csl', '');
    if (options.syncCitations) yaml = embedCitedReferences(yaml, body, citationLibraryFor(doc));
    const next = combineFrontmatter(yaml, body);
    updateDocumentContent(doc, next, { coalesce: false });
    renderDocument({ focus: true });
    const cursor = start + markdown.length;
    $('#source-editor').setSelectionRange(Math.min(cursor, $('#source-editor').value.length), Math.min(cursor, $('#source-editor').value.length));
    $('#source-editor').focus();
    return true;
  }
  const canvas = $('#document-canvas');
  const originalBody = htmlToMarkdown(canvas);
  const inserted = insertHtmlAtCanvasRange(canvas, target.range, html);
  if (!inserted) {
    showToast('The insertion point could not be restored. Place the cursor in the document and try again.', 'warning');
    return false;
  }
  body = htmlToMarkdown(canvas);
  body = transformBody(body);
  if (options.expectedCitationKeys?.length && !citationInsertionWasSerialized(originalBody, body, markdown)) {
    showToast(`The citation could not be serialized into the document (${options.expectedCitationKeys.map(key => `@${key}`).join(', ')}). Try placing the cursor in editable document text and inserting again.`, 'warning');
    return false;
  }
  if (options.citationStyle) yaml = setYamlScalar(yaml, 'markdown_editor_csl_style', options.citationStyle);
  if (options.cslUrl !== undefined) yaml = options.cslUrl ? setYamlScalar(yaml, 'csl', options.cslUrl) : replaceYamlTopLevelBlock(yaml, 'csl', '');
  if (options.syncCitations) yaml = embedCitedReferences(yaml, body, citationLibraryFor(doc));
  updateDocumentContent(doc, combineFrontmatter(yaml, body), { coalesce: false });
  renderDocument({ focus: true });
  return true;
}

function insertFootnote() {
  const doc = currentDoc(); if (!doc) return;
  state.pendingInsertion = captureInsertionTarget();
  openTextareaPrompt('Insert footnote', 'Footnote text', '', 'Insert Footnote', value => {
    if (!value.trim()) return;
    const id = nextFootnoteId(doc.content);
    applyEditorInsertion(`[^${id}]`, `<sup class="pme-footnote-ref" contenteditable="false" data-footnote-ref="${escapeHtml(id)}">${escapeHtml(id)}</sup>`, body => upsertFootnoteDefinition(body, id, value));
    state.pendingInsertion = null;
  });
}

function editFootnote(id) {
  const doc = currentDoc(); if (!doc) return;
  const { yaml, body } = splitFrontmatter(doc.content);
  const note = extractFootnoteDefinitions(body).definitions.get(id) || '';
  openTextareaPrompt(`Edit footnote ${id}`, 'Footnote text', note, 'Save Footnote', value => {
    const nextBody = upsertFootnoteDefinition(body, id, value);
    updateDocumentContent(doc, combineFrontmatter(yaml, nextBody), { coalesce: false });
    renderDocument({ focus: true });
  });
}

function editInlineFootnote(node) {
  const doc = currentDoc(); if (!doc) return;
  const original = decodeBase64Utf8(node.dataset.note || '');
  openTextareaPrompt('Edit inline footnote', 'Footnote text', original, 'Save Footnote', value => {
    node.dataset.note = encodeBase64Utf8(value);
    const body = htmlToMarkdown($('#document-canvas'));
    const yaml = splitFrontmatter(doc.content).yaml;
    updateDocumentContent(doc, combineFrontmatter(yaml, body), { coalesce: false });
    renderDocument({ focus: true });
  });
}

function openTextareaPrompt(title, label, initial, saveLabel, onSave) {
  dialog.innerHTML = `<form method="dialog"><div class="dialog-head"><h2>${escapeHtml(title)}</h2><button class="dialog-close" value="cancel" aria-label="Close">×</button></div><div class="dialog-content"><label class="dialog-label">${escapeHtml(label)}<textarea id="feature-textarea" class="large-textarea" rows="8" spellcheck="true">${escapeHtml(initial)}</textarea></label></div><div class="dialog-actions"><button class="secondary-button" value="cancel">Cancel</button><button class="primary-button" value="save">${escapeHtml(saveLabel)}</button></div></form>`;
  dialog.showModal();
  dialog.addEventListener('close', () => {
    if (dialog.returnValue !== 'save') return;
    const value = $('#feature-textarea')?.value ?? '';
    onSave(value);
  }, { once: true });
  $('#feature-textarea').focus();
}

function insertMath() {
  const doc = currentDoc(); if (!doc) return;
  state.pendingInsertion = captureInsertionTarget();
  dialog.innerHTML = `<form method="dialog"><div class="dialog-head"><h2>Insert LaTeX math</h2><button class="dialog-close" value="cancel" aria-label="Close">×</button></div><div class="dialog-content"><label class="dialog-label">LaTeX source<textarea id="math-source" class="large-textarea" rows="7" placeholder="\\frac{a}{b} = c" spellcheck="false"></textarea></label><label class="check-option math-display-option"><input type="checkbox" id="math-display"> Display math (centered, on its own line)</label><p class="muted-copy">Use standard Pandoc dollar delimiters in Source mode. MathJax renders LaTeX locally in your browser. MathJax is bundled with the app, so rendering works offline after the app shell has been cached.</p></div><div class="dialog-actions"><button class="secondary-button" value="cancel">Cancel</button><button class="primary-button" value="save">Insert Math</button></div></form>`;
  dialog.showModal();
  dialog.addEventListener('close', () => {
    if (dialog.returnValue !== 'save') { state.pendingInsertion = null; return; }
    const latex = normalizeMathSource($('#math-source')?.value);
    if (!latex) { state.pendingInsertion = null; return; }
    const display = $('#math-display').checked;
    const syntax = display ? `\n$$\n${latex}\n$$\n` : `$${latex}$`;
    const html = display ? mathBlockToHtml(latex, '$$') : mathNodeHtml(latex, false, '$');
    applyEditorInsertion(syntax, html);
    state.pendingInsertion = null;
  }, { once: true });
  $('#math-source').focus();
}

function editMathNode(node) {
  const doc = currentDoc(); if (!doc) return;
  const original = decodeBase64Utf8(node.dataset.latex || '');
  const delimiter = node.dataset.mathDelimiter || '$';
  dialog.innerHTML = `<form method="dialog"><div class="dialog-head"><h2>Edit LaTeX source</h2><button class="dialog-close" value="cancel" aria-label="Close">×</button></div><div class="dialog-content"><label class="dialog-label">LaTeX source<textarea id="math-source" class="large-textarea" rows="7" spellcheck="false">${escapeHtml(original)}</textarea></label><label class="check-option math-display-option"><input type="checkbox" id="math-display" ${delimiter === '$$' || delimiter === '\\[' ? 'checked' : ''}> Display math</label></div><div class="dialog-actions"><button class="secondary-button" value="cancel">Cancel</button><button class="primary-button" value="save">Apply Math</button></div></form>`;
  dialog.showModal();
  dialog.addEventListener('close', () => {
    if (dialog.returnValue !== 'save') return;
    const latex = normalizeMathSource($('#math-source')?.value); if (!latex) return;
    const display = $('#math-display').checked;
    const nextNode = document.createElement(display ? 'div' : 'span');
    nextNode.innerHTML = display ? mathBlockToHtml(latex, delimiter === '\\[' ? '\\[' : '$$') : mathNodeHtml(latex, false, delimiter === '\\(' ? '\\(' : '$');
    const replacement = nextNode.firstElementChild;
    node.replaceWith(replacement);
    const body = htmlToMarkdown($('#document-canvas'));
    const yaml = splitFrontmatter(doc.content).yaml;
    updateDocumentContent(doc, combineFrontmatter(yaml, body), { coalesce: false });
    renderDocument({ focus: true });
  }, { once: true });
  $('#math-source').focus();
}

function metadataFieldLabel(key) {
  const overrides = {
    'title-meta': 'Title metadata', 'author-meta': 'Author metadata', 'date-meta': 'Date metadata',
    'toc-depth': 'Table of contents depth', 'reference-section-title': 'Reference section title',
    'include-before': 'Include before body', 'include-after': 'Include after body',
    'header-includes': 'Header includes', 'section-numbering': 'Section numbering',
    'page-numbering': 'Page numbering', 'pdf-trailer-id': 'PDF trailer ID'
  };
  return overrides[key] || key.replace(/[-_]/g, ' ').replace(/\b\w/g, character => character.toUpperCase());
}

function metadataFieldControl(key, value = '') {
  const id = `metadata-value-${key.replace(/[^a-z0-9_-]/gi, '-')}`;
  return `<label class="metadata-field" for="${id}"><span>${escapeHtml(metadataFieldLabel(key))}<code>${escapeHtml(key)}</code></span><textarea id="${id}" data-metadata-key="${escapeHtml(key)}" rows="1" spellcheck="false" placeholder="YAML value">${escapeHtml(value)}</textarea></label>`;
}

function metadataCustomRow(key = '', value = '') {
  return `<div class="metadata-custom-row" data-original-key="${escapeHtml(key)}"><label>Field name<input class="metadata-custom-key" value="${escapeHtml(key)}" placeholder="custom-field" spellcheck="false"></label><label>YAML value<textarea class="metadata-custom-value" rows="2" spellcheck="false" placeholder="string, list, or nested YAML">${escapeHtml(value)}</textarea></label><button type="button" class="quiet-button metadata-remove-field" aria-label="Remove field" title="Remove field">×</button></div>`;
}

function openMetadataEditor() {
  const doc = currentDoc();
  if (!doc) return;
  const yaml = splitFrontmatter(doc.content).yaml;
  const { entries } = splitTopLevelYamlEntries(yaml);
  const entriesByKey = new Map(entries.map(entry => [entry.key, entry.value]));
  const groupsMarkup = PANDOC_METADATA_FIELD_GROUPS.map(group => `
    <details class="metadata-field-group" ${group.open ? 'open' : ''}>
      <summary><span>${escapeHtml(group.title)}</span><small>${escapeHtml(group.description)}</small></summary>
      <div class="metadata-field-grid">${group.fields.map(key => metadataFieldControl(key, entriesByKey.get(key) || '')).join('')}</div>
    </details>`).join('');
  const customEntries = entries.filter(entry => !PANDOC_METADATA_KEYS.has(entry.key));

  dialog.className = 'app-dialog metadata-dialog';
  dialog.innerHTML = `<form method="dialog">
    <div class="dialog-head"><h2>Pandoc Metadata</h2><button class="dialog-close" value="cancel" aria-label="Close">×</button></div>
    <div class="dialog-content metadata-editor-content">
      <p class="muted-copy">The first four fields match the Metadata sidebar in the same order. Values are YAML snippets: use <code>- item</code> lines for lists and indented key/value pairs for maps. Pandoc also accepts custom metadata keys; add those under Additional metadata. Use the YAML button in the sidebar for unrestricted document-level YAML editing.</p>
      ${groupsMarkup}
      <details class="metadata-field-group custom-metadata-group">
        <summary><span>Additional / custom metadata</span><small>Existing unlisted fields, app-specific fields, and custom template/filter values</small></summary>
        <div class="metadata-custom-fields" id="metadata-custom-fields">${customEntries.map(entry => metadataCustomRow(entry.key, entry.value)).join('')}</div>
        <button type="button" class="secondary-button metadata-add-field" id="metadata-add-field">Add metadata field</button>
      </details>
    </div>
    <div class="dialog-actions"><button class="secondary-button" value="cancel">Cancel</button><button type="button" class="primary-button" id="metadata-apply">Apply Metadata</button></div>
  </form>`;
  dialog.showModal();

  const customFields = $('#metadata-custom-fields');
  $('#metadata-add-field').addEventListener('click', () => {
    customFields.insertAdjacentHTML('beforeend', metadataCustomRow());
    customFields.querySelector('.metadata-custom-row:last-child .metadata-custom-key')?.focus();
  });
  const removedCustomKeys = new Set();
  customFields.addEventListener('click', event => {
    const remove = event.target.closest('.metadata-remove-field');
    if (!remove) return;
    const row = remove.closest('.metadata-custom-row');
    if (row?.dataset.originalKey) removedCustomKeys.add(row.dataset.originalKey);
    row?.remove();
  });

  $('#metadata-apply').addEventListener('click', () => {
    const active = currentDoc();
    if (!active || active.id !== doc.id) {
      showToast('The document changed while the metadata editor was open.', 'warning');
      return;
    }
    const updates = new Map();
    for (const input of $$('[data-metadata-key]', dialog)) updates.set(input.dataset.metadataKey, input.value);
    for (const key of removedCustomKeys) updates.set(key, '');

    const customRows = $$('.metadata-custom-row', dialog);
    for (const row of customRows) {
      const originalKey = row.dataset.originalKey || '';
      const key = $('.metadata-custom-key', row)?.value.trim() || '';
      const value = $('.metadata-custom-value', row)?.value || '';
      if (originalKey && key !== originalKey) updates.set(originalKey, '');
      if (!key && !value.trim()) {
        if (originalKey) updates.set(originalKey, '');
        continue;
      }
      if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(key)) {
        showToast(`Invalid metadata field name: ${key || '(empty)'}`, 'warning');
        $('.metadata-custom-key', row)?.focus();
        return;
      }
      if (PANDOC_METADATA_KEYS.has(key)) {
        showToast(`${key} is already available in the standard metadata fields above.`, 'warning');
        $('.metadata-custom-key', row)?.focus();
        return;
      }
      if (updates.has(key)) {
        showToast(`Duplicate metadata field: ${key}`, 'warning');
        $('.metadata-custom-key', row)?.focus();
        return;
      }
      updates.set(key, value);
    }

    try {
      const nextYaml = updateTopLevelYamlEntries(yaml, updates);
      const body = splitFrontmatter(active.content).body;
      updateDocumentContent(active, combineFrontmatter(nextYaml, body), { coalesce: false });
      dialog.close('save');
      renderDocument({ focus: true });
      showToast('Pandoc metadata updated.');
    } catch (error) {
      showToast(`Metadata could not be applied: ${error.message}`, 'warning');
    }
  });
}

function openYamlEditor() {
  dialog.className = 'app-dialog';
  const doc = currentDoc(); if (!doc) return;
  const yaml = splitFrontmatter(doc.content).yaml;
  dialog.innerHTML = `<form method="dialog"><div class="dialog-head"><h2>Advanced YAML metadata</h2><button class="dialog-close" value="cancel">×</button></div><div class="dialog-content"><p class="muted-copy">Edit Pandoc metadata and application-specific <code>markdown_editor_</code> fields. YAML is preserved as entered.</p><textarea id="yaml-editor" class="large-textarea" spellcheck="false">${escapeHtml(yaml)}</textarea></div><div class="dialog-actions"><button class="secondary-button" value="cancel">Cancel</button><button class="primary-button" value="save">Apply YAML</button></div></form>`;
  dialog.showModal();
  dialog.addEventListener('close', () => {
    if (dialog.returnValue !== 'save') return;
    const editor = $('#yaml-editor'); if (!editor) return;
    const current = currentDoc(); if (!current) return;
    const body = splitFrontmatter(current.content).body;
    const next = combineFrontmatter(editor.value, body);
    updateDocumentContent(current, next, { coalesce: false });
    renderDocument({ focus: true });
  }, { once: true });
}

function applyMetadata(event) {
  const doc = currentDoc(); if (!doc) return;
  const key = event?.target?.id?.replace(/^meta-/, '');
  if (!['title', 'subtitle', 'author', 'date'].includes(key)) return;
  const { yaml, body } = splitFrontmatter(doc.content);
  const nextYaml = updateYamlFields(yaml, { [key]: event.target.value });
  updateDocumentContent(doc, combineFrontmatter(nextYaml, body), { coalesce: false });
  renderDocument({ focus: false });
}

function openIssues() {
  const issues = renderIssues();
  const doc = currentDoc();
  const items = issues.length ? issues.map(item => `<li>${escapeHtml(item)}</li>`).join('') : '<li>No known compatibility issues detected by the current parser.</li>';
  openDialog('Document issues', `<p>${escapeHtml(doc?.filename || 'No document selected')}</p><ul class="issue-list">${items}</ul><p class="muted-copy">This initial parser covers common Markdown constructs. The absence of a warning does not certify full Pandoc compatibility.</p>`, [{ label: 'Close', value: 'close', primary: true }]);
}

function openPreferences() {
  const s = state.settings;
  dialog.innerHTML = `<form method="dialog"><div class="dialog-head"><h2>Preferences</h2><button class="dialog-close" value="cancel">×</button></div><div class="dialog-content preference-grid">
    <label>Theme<select id="pref-theme"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
    <label>Autosave delay<select id="pref-autosave"><option value="2000">2 seconds</option><option value="5000">5 seconds</option><option value="10000">10 seconds</option><option value="15000">15 seconds</option></select></label>
    <label>Body font<select id="pref-font"><option value="Georgia, serif">Serif</option><option value="Arial, sans-serif">Sans serif</option><option value="ui-monospace, monospace">Monospace</option></select></label>
    <label>Font size <output id="font-size-output">${s.fontSize}</output> px<input id="pref-size" type="range" min="14" max="23" value="${s.fontSize}"></label>
    <label>Line spacing <output id="line-output">${s.lineHeight}</output><input id="pref-line" type="range" min="1.3" max="2.1" step="0.05" value="${s.lineHeight}"></label>
    <label>Maximum text width <output id="width-output">${s.maxWidth}</output> px<input id="pref-width" type="range" min="620" max="1100" step="20" value="${s.maxWidth}"></label>
    <label class="check-label"><input id="pref-spellcheck" type="checkbox" ${s.spellcheck ? 'checked' : ''}> Browser spellchecking</label>
    <label class="check-label"><input id="pref-automatic" type="checkbox" ${s.automaticMarkdown ? 'checked' : ''}> Automatic Markdown parsing</label>
    <label class="check-label"><input id="pref-sync" type="checkbox" ${s.syncScroll ? 'checked' : ''}> Synchronize split-view scrolling</label>
  </div><div class="dialog-actions"><button class="secondary-button" value="cancel">Cancel</button><button class="primary-button" value="save">Save preferences</button></div></form>`;
  $('#pref-theme').value = s.theme; $('#pref-autosave').value = String(s.autosaveDelay); $('#pref-font').value = s.bodyFont;
  const updateOutputs = () => { $('#font-size-output').value = $('#pref-size').value; $('#line-output').value = $('#pref-line').value; $('#width-output').value = $('#pref-width').value; };
  ['pref-size','pref-line','pref-width'].forEach(id => $(`#${id}`).addEventListener('input', updateOutputs));
  dialog.showModal();
  dialog.addEventListener('close', async () => {
    if (dialog.returnValue !== 'save') return;
    state.settings = {
      ...state.settings, theme: $('#pref-theme')?.value || s.theme,
      autosaveDelay: Number($('#pref-autosave')?.value || s.autosaveDelay), bodyFont: $('#pref-font')?.value || s.bodyFont,
      fontSize: Number($('#pref-size')?.value || s.fontSize), lineHeight: Number($('#pref-line')?.value || s.lineHeight),
      maxWidth: Number($('#pref-width')?.value || s.maxWidth), spellcheck: Boolean($('#pref-spellcheck')?.checked),
      automaticMarkdown: Boolean($('#pref-automatic')?.checked), syncScroll: Boolean($('#pref-sync')?.checked)
    };
    await savePreferences(state.settings).catch(() => {}); applyPreferences(); renderDocument();
  }, { once: true });
}

function applyPreferences() {
  document.documentElement.dataset.theme = state.settings.theme;
  document.documentElement.style.setProperty('--document-font', state.settings.bodyFont);
  document.documentElement.style.setProperty('--document-font-size', `${state.settings.fontSize}px`);
  document.documentElement.style.setProperty('--document-line-height', state.settings.lineHeight);
  document.documentElement.style.setProperty('--document-max-width', `${state.settings.maxWidth}px`);
  $('#document-canvas').spellcheck = Boolean(state.settings.spellcheck);
}

function exportSettings() {
  downloadBlob(new Blob([JSON.stringify(state.settings, null, 2)], { type: 'application/json' }), 'pandoc-markdown-editor-settings.json');
}
function importSettings() { settingsInput.click(); }

function exportRecoveryBackup() {
  const payload = buildBackup(getSessionSnapshot());
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/vnd.pandoc-markdown-editor.backup+json' });
  downloadBlob(blob, `pandoc-markdown-editor-recovery-${new Date().toISOString().slice(0,10)}.pmebackup`);
}

async function importRecoveryBackup(file) {
  try {
    const text = await file.text();
    const session = validateBackup(JSON.parse(text));
    const choice = await askChoice('Replace current session?', `The backup contains ${session.documents.length} document(s). Importing it replaces all currently open documents, histories, and temporary citation workspace data.`, [
      ['Replace Session', 'confirm'], ['Cancel', 'cancel']
    ]);
    if (choice !== 'confirm') return;
    // Validate and stage the replacement before changing the active session.
    const stagedDocuments = session.documents.map(doc => ({ ...doc, history: doc.history || createHistory(doc.content) }));
    const previous = { documents: state.documents, activeId: state.activeId, mode: state.mode };
    state.documents = stagedDocuments;
    state.activeId = stagedDocuments.some(doc => doc.id === session.activeId) ? session.activeId : stagedDocuments[0]?.id || null;
    state.mode = ['interactive','source','split'].includes(session.mode) ? session.mode : 'interactive';
    try { await saveSession(getSessionSnapshot()); }
    catch (error) { state.documents = previous.documents; state.activeId = previous.activeId; state.mode = previous.mode; throw error; }
    renderDocument({ focus: true });
    showToast('Recovery backup imported.');
  } catch (error) { showToast(`Import failed: ${error.message}`, 'warning'); }
}

async function openFile(file) {
  if (!file) return;
  try {
    const content = await file.text();
    const references = [...content.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map(match => match[1]).filter(src => !src.startsWith('data:'));
    if (references.length) {
      const choice = await askChoice('Image references found', `This document contains ${references.length} non-embedded image reference(s). This initial build can preserve them, but does not yet provide the full image-resolution workflow.`, [
        ['Preserve References', 'preserve'], ['Cancel Open', 'cancel']
      ]);
      if (choice !== 'preserve') return;
    }
    const doc = makeDocument(content, file.name || 'untitled.md');
    state.documents.push(doc); state.activeId = doc.id; renderDocument({ focus: true }); scheduleAutosave();
  } catch (error) { showToast(`Could not open file: ${error.message}`, 'warning'); }
}

async function openUrl() {
  const url = await askText('Open URL', 'Markdown URL', 'https://example.com/document.md');
  if (!url) return;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Request failed (${response.status}).`);
    const content = await response.text();
    const name = new URL(url).pathname.split('/').filter(Boolean).at(-1) || 'remote-document.md';
    state.documents.push(makeDocument(content, name)); state.activeId = state.documents.at(-1).id;
    renderDocument({ focus: true }); scheduleAutosave();
  } catch (error) { showToast(`Could not retrieve URL. It may be blocked by CORS. ${error.message}`, 'warning'); }
}

async function enterMarkdown() {
  dialog.innerHTML = `<form method="dialog"><div class="dialog-head"><h2>Enter Markdown</h2><button class="dialog-close" value="cancel">×</button></div><div class="dialog-content"><textarea id="pasted-markdown" class="large-textarea" placeholder="# New document\n\nStart writing in Pandoc Markdown…"></textarea></div><div class="dialog-actions"><button class="secondary-button" value="cancel">Cancel</button><button class="primary-button" value="open">Open in new tab</button></div></form>`;
  dialog.showModal();
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'open') { state.documents.push(makeDocument($('#pasted-markdown')?.value || '', 'untitled.md')); state.activeId = state.documents.at(-1).id; renderDocument({ focus: true }); scheduleAutosave(); }
  }, { once: true });
}

function showAbout() {
  const repo = PROJECT_LINKS.repositoryUrl ? `<a href="${escapeHtml(PROJECT_LINKS.repositoryUrl)}" target="_blank" rel="noopener noreferrer">Project repository</a>` : '<span class="muted-copy">Repository link will be configured after repository creation.</span>';
  const docs = `<a href="${escapeHtml(PROJECT_LINKS.documentationUrl)}" target="_blank" rel="noopener noreferrer">README / documentation</a>`;
  const license = `<a href="${escapeHtml(PROJECT_LINKS.licenseUrl)}" target="_blank" rel="noopener noreferrer">GNU GPL v3.0 license</a>`;
  openDialog('About Pandoc Markdown Editor', `<div class="about-mark"><span class="brand-mark large">P</span><div><strong>Pandoc Markdown Editor v1.4.0</strong><p>Browser-based editor for Pandoc Markdown.</p></div></div><dl class="about-details"><dt>Format</dt><dd>Pandoc Markdown</dd><dt>Version</dt><dd>1.4.0</dd><dt>Project</dt><dd>${repo}</dd><dt>Documentation</dt><dd>${docs}</dd><dt>License</dt><dd>${license}</dd><dt>Storage</dt><dd>Local browser storage</dd></dl>`, [{ label: 'Close', value: 'close', primary: true }]);
}

function showShortcuts() {
  const shortcuts = [['Bold','Ctrl+B'],['Italic','Ctrl+I'],['Underline','Ctrl+U'],['Insert link','Ctrl+K'],['Inline code','Ctrl+Shift+K'],['Save recovery snapshot','Ctrl+S'],['Undo','Ctrl+Z'],['Redo','Ctrl+Shift+Z / Ctrl+Y'],['Find','Ctrl+F'],['Find / Replace','Ctrl+H'],['Download Markdown','Ctrl+Shift+S'],['New document','Ctrl+Shift+N'],['Open file','Ctrl+Shift+O'],['Close document','Ctrl+Shift+W'],['Toggle sidebar','Ctrl+Shift+M'],['Switch editing mode','Ctrl+Shift+E']];
  openDialog('Keyboard shortcuts', `<div class="shortcut-list">${shortcuts.map(([label,key]) => `<div><span>${label}</span><kbd>${key}</kbd></div>`).join('')}</div><p class="muted-copy">On macOS, use Command instead of Ctrl.</p>`, [{ label: 'Close', value: 'close', primary: true }]);
}

function showFind(replace = false) {
  state.findReplace = replace;
  const bar = $('#findbar'); bar.hidden = false;
  $('#replace-input').hidden = !replace; $('#find-replace').hidden = !replace; $('#find-replace-all').hidden = !replace;
  $('#find-input').focus();
}
function findMatches(term, caseSensitive) {
  const doc = currentDoc(); if (!doc || !term) return [];
  const text = doc.content; const haystack = caseSensitive ? text : text.toLowerCase(); const needle = caseSensitive ? term : term.toLowerCase();
  const matches = []; let from = 0;
  while ((from = haystack.indexOf(needle, from)) !== -1) { matches.push(from); from += Math.max(1, needle.length); }
  return matches;
}
function updateFindCount() {
  const matches = findMatches($('#find-input').value, $('#find-case').checked);
  $('#find-count').textContent = `${matches.length} result${matches.length === 1 ? '' : 's'}`;
  return matches;
}
function replaceAll() {
  const doc = currentDoc(); if (!doc) return;
  const term = $('#find-input').value; const replacement = $('#replace-input').value; if (!term) return;
  let content = doc.content;
  if ($('#find-case').checked) content = content.split(term).join(replacement);
  else content = content.replace(new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), replacement);
  updateDocumentContent(doc, content, { coalesce: false }); renderDocument({ focus: true }); updateFindCount();
}

async function convertImagesToBase64() {
  const doc = currentDoc(); if (!doc) return;
  const refs = [...doc.content.matchAll(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g)]
    .filter(match => !/^data:/i.test(match[2]));
  const grouped = new Map();
  for (const match of refs) {
    const url = match[2];
    if (!grouped.has(url)) grouped.set(url, { url, alts: new Set(), count: 0 });
    const item = grouped.get(url); item.alts.add(match[1] || 'image'); item.count++;
  }
  const images = [...grouped.values()];
  if (!images.length) { showToast('No external image references found.'); return; }
  const imageRows = images.map((item, index) => `<label class="image-convert-row"><input type="checkbox" class="image-convert-check" value="${encodeBase64Utf8(item.url)}" checked><span class="image-convert-copy"><strong>${escapeHtml([...item.alts].slice(0, 2).join(' · '))}${item.alts.size > 2 ? ' …' : ''}</strong><small>${escapeHtml(item.url)}</small><small>${item.count} occurrence(s)</small></span><span class="image-convert-status" id="image-convert-status-${index}">Pending</span></label>`).join('');
  dialog.innerHTML = `<form method="dialog"><div class="dialog-head"><h2>Convert external images to Base64</h2><button class="dialog-close" value="cancel" aria-label="Close">×</button></div><div class="dialog-content image-convert-content"><p class="muted-copy">Selected image URLs will be fetched and embedded as data URLs in the Markdown. Each distinct URL is fetched once. Remote servers must allow browser CORS access; failed URLs remain unchanged.</p><div class="image-convert-toolbar"><label class="check-option"><input type="checkbox" id="image-convert-all" checked> Select all</label><span>${images.length} distinct URL(s) · ${refs.length} occurrence(s)</span></div><div class="image-convert-list">${imageRows}</div><p class="muted-copy">Files larger than 20 MB or responses that are not images are skipped. Base64 data increases Markdown file size.</p><p id="image-convert-message" class="image-convert-message" aria-live="polite"></p></div><div class="dialog-actions"><button class="secondary-button" value="cancel">Close</button><button class="primary-button" type="button" id="image-convert-run">Convert selected</button></div></form>`;
  dialog.showModal();
  const selectAll = $('#image-convert-all');
  selectAll.addEventListener('change', () => $$('.image-convert-check').forEach(input => { input.checked = selectAll.checked; }));
  $$('.image-convert-check').forEach(input => input.addEventListener('change', () => {
    selectAll.checked = $$('.image-convert-check').every(check => check.checked);
  }));
  $('#image-convert-run').addEventListener('click', async event => {
    const button = event.currentTarget;
    const selected = $$('.image-convert-check:checked').map(input => decodeBase64Utf8(input.value));
    if (!selected.length) { $('#image-convert-message').textContent = 'Select at least one image URL.'; return; }
    button.disabled = true; button.textContent = 'Converting…';
    const conversion = new Map(); const failures = [];
    let totalBytes = 0;
    for (const url of selected) {
      const row = images.find(item => item.url === url);
      const index = images.indexOf(row);
      const status = $(`#image-convert-status-${index}`);
      if (status) status.textContent = 'Fetching…';
      try {
        const resolved = new URL(url, location.href);
        if (!['http:', 'https:'].includes(resolved.protocol)) throw new Error('Only HTTP(S) images can be fetched.');
        const response = await fetch(resolved.href, { mode: 'cors', credentials: 'omit', redirect: 'follow' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        if (!blob.type.toLowerCase().startsWith('image/')) throw new Error(`Response is not an image (${blob.type || 'unknown content type'}).`);
        if (blob.size > 20 * 1024 * 1024) throw new Error('Image exceeds the 20 MB limit.');
        if (totalBytes + blob.size > 50 * 1024 * 1024) throw new Error('Batch exceeds the 50 MB total limit.');
        const dataUrl = await fileToDataUrl(blob);
        conversion.set(url, dataUrl); totalBytes += blob.size;
        if (status) status.textContent = 'Converted';
      } catch (error) {
        failures.push({ url, message: error.message || 'Fetch failed' });
        if (status) status.textContent = 'Failed';
      }
    }
    if (conversion.size) {
      const updated = doc.content.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (whole, alt, url, title) => {
        const dataUrl = conversion.get(url);
        return dataUrl ? `![${alt}](${dataUrl}${title ? ` \"${title}\"` : ''})` : whole;
      });
      updateDocumentContent(doc, updated, { coalesce: false });
      renderDocument({ focus: true });
    }
    const summary = `${conversion.size} URL(s) converted, ${failures.length} failed; ${totalBytes.toLocaleString()} bytes embedded.`;
    $('#image-convert-message').textContent = failures.length ? `${summary} ${failures.slice(0, 3).map(item => `${item.url}: ${item.message}`).join(' · ')}` : summary;
    showToast(summary, failures.length ? 'warning' : 'normal');
    button.disabled = false; button.textContent = 'Convert selected';
    if (!failures.length) dialog.close('done');
  });
}

function handleAction(action) {
  $('#menu-popover').hidden = true;
  switch (action) {
    case 'new': newDocument(); break;
    case 'open': fileInput.click(); break;
    case 'url': openUrl(); break;
    case 'paste': enterMarkdown(); break;
    case 'download': markdownDownload(); break;
    case 'export-document': openExportDialog(); break;
    case 'close': closeDocument(); break;
    case 'undo': undo(); break;
    case 'redo': redo(); break;
    case 'find': showFind(false); break;
    case 'replace': showFind(true); break;
    case 'metadata': openMetadataEditor(); break;
    case 'selectall': (state.mode === 'source' ? $('#source-editor') : $('#document-canvas')).select?.(); break;
    case 'mode-interactive': setMode('interactive'); break;
    case 'mode-source': setMode('source'); break;
    case 'mode-split': setMode('split'); break;
    case 'sidebar': toggleSidebar(); break;
    case 'focus': toggleFocusMode(); break;
    case 'link': insertLink(); break;
    case 'image': imageInput.click(); break;
    case 'codeblock': insertCodeBlock(); break;
    case 'table': insertTable(); break;
    case 'hr': executeCommand('hr'); break;
    case 'citation': openCitationManager(); break;
    case 'footnote': insertFootnote(); break;
    case 'math': insertMath(); break;
    case 'bold': case 'italic': case 'underline': case 'strikeThrough': case 'code': case 'quote': executeCommand(action); break;
    case 'convert-images': convertImagesToBase64(); break;
    case 'issues': openIssues(); break;
    case 'backup-export': exportRecoveryBackup(); break;
    case 'backup-import': backupInput.click(); break;
    case 'backup-settings': openDialog('Backup & Restore', '<p>Export or import a complete recovery backup, including all open documents and their editing histories.</p>', [{ label: 'Export Recovery Backup', value: 'export', primary: true }, { label: 'Import Recovery Backup', value: 'import' }, { label: 'Close', value: 'close' }]).then(value => { if (value === 'export') exportRecoveryBackup(); if (value === 'import') backupInput.click(); }); break;
    case 'settings-export': exportSettings(); break;
    case 'settings-import': importSettings(); break;
    case 'preferences': openPreferences(); break;
    case 'shortcuts': showShortcuts(); break;
    case 'about': showAbout(); break;
  }
}

function toggleSidebar() {
  state.sidebarVisible = !state.sidebarVisible;
  $('#sidebar').hidden = !state.sidebarVisible;
  $('#workspace').classList.toggle('sidebar-hidden', !state.sidebarVisible);
}
function toggleFocusMode() {
  state.focusMode = !state.focusMode;
  $('#application').classList.toggle('focus-mode', state.focusMode);
  $('#focus-toggle').title = state.focusMode ? 'Exit focus mode' : 'Focus mode';
}

function bindEvents() {
  $('#app').addEventListener('click', event => {
    const menu = event.target.closest('.menu-trigger'); if (menu) { renderMenu(menu.dataset.menu); return; }
    const sidebarToggle = event.target.closest('[data-sidebar-toggle]'); if (sidebarToggle) { toggleSidebarSection(sidebarToggle.dataset.sidebarToggle); return; }
    const menuAction = event.target.closest('.menu-item'); if (menuAction) { handleAction(menuAction.dataset.action); return; }
    const mode = event.target.closest('[data-mode]'); if (mode) { setMode(mode.dataset.mode); return; }
    const tab = event.target.closest('.document-tab');
    if (tab) {
      const close = event.target.closest('[data-close]');
      if (close) { event.stopPropagation(); closeDocument(close.dataset.close); }
      else activateDocument(tab.dataset.id);
      return;
    }
    const outline = event.target.closest('[data-heading-index]'); if (outline) { navigateToHeading(Number(outline.dataset.headingIndex)); return; }
    const command = event.target.closest('[data-command]'); if (command) { executeCommand(command.dataset.command); return; }
  });
  document.addEventListener('click', event => { if (!event.target.closest('.menu-popover') && !event.target.closest('.menu-trigger')) $('#menu-popover').hidden = true; });
  $('#new-tab').addEventListener('click', () => newDocument());
  $('#welcome-new').addEventListener('click', () => newDocument());
  $('#welcome-open').addEventListener('click', () => fileInput.click());
  $('#welcome-url').addEventListener('click', openUrl);
  $('#welcome-paste').addEventListener('click', enterMarkdown);
  $('#focus-toggle').addEventListener('click', toggleFocusMode);
  $('#theme-toggle').addEventListener('click', () => { state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark'; applyPreferences(); savePreferences(state.settings).catch(() => {}); });
  $('#collapse-sidebar').addEventListener('click', toggleSidebar);
  $('#metadata-advanced').addEventListener('click', openYamlEditor);
  ['meta-title','meta-subtitle','meta-author','meta-date'].forEach(id => $(`#${id}`).addEventListener('change', event => applyMetadata(event)));
  $('#issues-open').addEventListener('click', openIssues);
  $('#block-style').addEventListener('change', event => {
    const value = event.target.value;
    if (value.startsWith('h')) document.execCommand('formatBlock', false, value);
    else if (value === 'blockquote') document.execCommand('formatBlock', false, 'blockquote');
    else if (value === 'pre') document.execCommand('formatBlock', false, 'pre');
    else document.execCommand('formatBlock', false, 'p');
    readVisualEditor();
    syncBlockStyleToolbar();
  });
  $('#document-canvas').addEventListener('focus', () => { state.activePane = 'visual'; syncBlockStyleToolbar(); });
  $('#source-editor').addEventListener('focus', () => { state.activePane = 'source'; });
  $('#document-canvas').addEventListener('beforeinput', handleVisualEditorBeforeInput);
  $('#document-canvas').addEventListener('input', handleVisualEditorInput);
  // Some browsers report the final contenteditable selection after the input
  // event's handler has run. Retry only on Markdown delimiter/space keyups so
  // shortcut conversion is not dependent on that event-order detail. A
  // successful input conversion changes the DOM, so this retry becomes a no-op.
  $('#document-canvas').addEventListener('keyup', event => {
    syncBlockStyleToolbar({ resetIfOutside: true });
    if (event.key === 'Enter') setTimeout(() => syncBlockStyleToolbar({ resetIfOutside: true }), 0);
    if (event.isComposing || !['*', '_', '~', '`', ' '].includes(event.key)) return;
    handleVisualEditorInput({ autoformatOnly: true });
  });
  document.addEventListener('selectionchange', syncBlockStyleToolbar);
  $('#source-editor').addEventListener('input', readSourceEditor);
  $('#source-editor').addEventListener('scroll', () => { $('#source-gutter').scrollTop = $('#source-editor').scrollTop; });
  $('#document-canvas').addEventListener('scroll', () => {});
  $('#document-canvas').addEventListener('paste', handlePaste);
  $('#document-canvas').addEventListener('click', event => {
    const citation = event.target.closest('.pme-citation'); if (citation) { event.preventDefault(); openCitationManager(citation); return; }
    const footnoteRef = event.target.closest('[data-footnote-ref]'); if (footnoteRef) { event.preventDefault(); editFootnote(footnoteRef.dataset.footnoteRef); return; }
    const footnoteDefinition = event.target.closest('[data-footnote-definition]'); if (footnoteDefinition) { editFootnote(footnoteDefinition.dataset.footnoteDefinition); return; }
    const inlineFootnote = event.target.closest('.pme-footnote-inline'); if (inlineFootnote) { editInlineFootnote(inlineFootnote); return; }
    const link = event.target.closest('a[href]');
    if (link) { event.preventDefault(); const href = link.getAttribute('href'); if (href && href !== '#blocked-url') window.open(href, '_blank', 'noopener,noreferrer'); return; }
    const raw = event.target.closest('[data-raw]'); if (raw) editRawNode(raw);
    const math = event.target.closest('[data-latex]'); if (math) editMathNode(math);
  });
  fileInput.addEventListener('change', () => { openFile(fileInput.files[0]); fileInput.value = ''; });
  imageInput.addEventListener('change', async () => { const file = imageInput.files[0]; if (!file) return; const data = await fileToDataUrl(file); insertImageMarkdown(file.name, data); imageInput.value = ''; });
  backupInput.addEventListener('change', () => { const file = backupInput.files[0]; if (file) importRecoveryBackup(file); backupInput.value = ''; });
  citationInput.addEventListener('change', importCitationFile);
  settingsInput.addEventListener('change', async () => {
    const file = settingsInput.files[0]; if (!file) return;
    try {
      const incoming = validateSettingsImport(JSON.parse(await file.text()));
      const choice = await askChoice('Replace preferences?', 'Importing settings replaces all current application preferences.', [['Replace Preferences','confirm'],['Cancel','cancel']]);
      if (choice === 'confirm') { state.settings = incoming; await savePreferences(incoming); applyPreferences(); showToast('Settings imported.'); }
    } catch (error) { showToast(`Settings import failed: ${error.message}`, 'warning'); }
    settingsInput.value = '';
  });
  $('#find-input').addEventListener('input', updateFindCount);
  $('#find-case').addEventListener('change', updateFindCount);
  $('#find-next').addEventListener('click', () => navigateFind(1));
  $('#find-prev').addEventListener('click', () => navigateFind(-1));
  $('#find-close').addEventListener('click', () => $('#findbar').hidden = true);
  $('#find-replace-all').addEventListener('click', replaceAll);
  $('#find-replace').addEventListener('click', replaceOne);
  window.addEventListener('keydown', handleShortcuts);
  window.addEventListener('pagehide', () => { if (state.documents.length) saveSession(getSessionSnapshot()).catch(() => {}); });
}

function navigateFind(direction) {
  const term = $('#find-input').value; const matches = updateFindCount(); if (!term || !matches.length) return;
  const doc = currentDoc();
  const caret = state.findCaret ?? 0;
  const next = direction > 0 ? matches.find(pos => pos >= caret + (direction > 0 ? term.length : 0)) ?? matches[0] : matches.filter(pos => pos < caret).at(-1) ?? matches.at(-1);
  state.findCaret = next;
  if (state.mode === 'source') { $('#source-editor').focus(); $('#source-editor').setSelectionRange(next, next + term.length); }
  else { showToast(`Match at character ${next + 1} of ${doc.content.length}`); }
}
function replaceOne() {
  const term = $('#find-input').value; if (!term) return;
  const doc = currentDoc(); const caret = state.findCaret ?? 0;
  const actual = doc.content.slice(caret, caret + term.length);
  if (actual.toLowerCase() !== term.toLowerCase()) { navigateFind(1); return; }
  updateDocumentContent(doc, doc.content.slice(0, caret) + $('#replace-input').value + doc.content.slice(caret + term.length), { coalesce: false });
  renderDocument({ focus: true }); updateFindCount();
}

function handleShortcuts(event) {
  const mod = event.ctrlKey || event.metaKey;
  if (!mod) {
    if (event.key === 'Escape' && state.focusMode) toggleFocusMode();
    return;
  }
  const key = event.key.toLowerCase();
  if (key === 's' && event.shiftKey) { event.preventDefault(); markdownDownload(); }
  else if (key === 's') { event.preventDefault(); saveRecovery(); }
  else if (key === 'z' && event.shiftKey || key === 'y') { event.preventDefault(); redo(); }
  else if (key === 'z') { event.preventDefault(); undo(); }
  else if (key === 'f') { event.preventDefault(); showFind(false); }
  else if (key === 'h') { event.preventDefault(); showFind(true); }
  else if (key === 'b') { event.preventDefault(); executeCommand('bold'); }
  else if (key === 'i') { event.preventDefault(); executeCommand('italic'); }
  else if (key === 'u') { event.preventDefault(); executeCommand('underline'); }
  else if (key === 'k') { event.preventDefault(); insertLink(); }
  else if (key === 'n' && event.shiftKey) { event.preventDefault(); newDocument(); }
  else if (key === 'o' && event.shiftKey) { event.preventDefault(); fileInput.click(); }
  else if (key === 'w' && event.shiftKey) { event.preventDefault(); closeDocument(); }
  else if (key === 'm' && event.shiftKey) { event.preventDefault(); toggleSidebar(); }
  else if (key === 'e' && event.shiftKey) { event.preventDefault(); setMode(state.mode === 'interactive' ? 'source' : 'interactive'); }
}

function handlePaste(event) {
  const image = [...(event.clipboardData?.items || [])].find(item => item.type.startsWith('image/'));
  if (image) {
    event.preventDefault();
    const file = image.getAsFile();
    if (file) fileToDataUrl(file).then(data => insertImageMarkdown(file.name || 'pasted-image', data));
    return;
  }
  const html = event.clipboardData?.getData('text/html');
  if (html) {
    event.preventDefault();
    const template = document.createElement('template'); template.innerHTML = html;
    template.content.querySelectorAll('script,style,iframe,object,embed,link,meta').forEach(node => node.remove());
    template.content.querySelectorAll('*').forEach(node => {
      for (const attr of [...node.attributes]) {
        const keep = node.tagName === 'A' ? ['href','title'] : node.tagName === 'IMG' ? ['src','alt','title'] : [];
        if (!keep.includes(attr.name.toLowerCase())) node.removeAttribute(attr.name);
      }
      if (node.tagName === 'A') {
        const href = node.getAttribute('href');
        if (href) node.setAttribute('href', safeUrl(href));
        node.setAttribute('target', '_blank'); node.setAttribute('rel', 'noopener noreferrer');
      }
      if (node.tagName === 'IMG') {
        const src = node.getAttribute('src');
        if (src) node.setAttribute('src', safeUrl(src));
      }
    });
    const allowed = new Set(['P','DIV','H1','H2','H3','H4','H5','H6','UL','OL','LI','STRONG','B','EM','I','U','S','DEL','A','IMG','BLOCKQUOTE','PRE','CODE','BR','TABLE','THEAD','TBODY','TR','TH','TD']);
    template.content.querySelectorAll('*').forEach(node => { if (!allowed.has(node.tagName)) node.replaceWith(...node.childNodes); });
    document.execCommand('insertHTML', false, template.innerHTML);
    readVisualEditor();
  }
}
function fileToDataUrl(file) { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error); reader.readAsDataURL(file); }); }
function insertImageMarkdown(name, dataUrl) {
  if (state.mode === 'source') {
    const input = $('#source-editor'); const at = input.selectionStart; input.setRangeText(`![${name}](${dataUrl})`, at, input.selectionEnd, 'end'); readSourceEditor();
  } else {
    document.execCommand('insertHTML', false, `<img src="${dataUrl}" alt="${escapeHtml(name)}">`); readVisualEditor();
  }
}

async function editRawNode(node) {
  const original = decodeBase64Utf8(node.dataset.raw);
  dialog.innerHTML = `<form method="dialog"><div class="dialog-head"><h2>Edit preserved source</h2><button class="dialog-close" value="cancel">×</button></div><div class="dialog-content"><p class="muted-copy">This construct is displayed as a source placeholder. Its contents are preserved in Markdown.</p><textarea id="raw-source-editor" class="large-textarea" spellcheck="false">${escapeHtml(original)}</textarea></div><div class="dialog-actions"><button class="secondary-button" value="cancel">Cancel</button><button class="primary-button" value="save">Apply source</button></div></form>`;
  dialog.showModal();
  dialog.addEventListener('close', () => {
    if (dialog.returnValue !== 'save') return;
    const value = $('#raw-source-editor')?.value; if (value == null) return;
    node.dataset.raw = encodeBase64Utf8(value); const code = node.querySelector('code'); if (code) code.textContent = value;
    readVisualEditor();
  }, { once: true });
}
async function initialize() {
  makeShell(); bindEvents();
  const [stored, preferences] = await Promise.all([loadSession().catch(error => { state.storageAvailable = false; showToast(`Browser recovery unavailable: ${error.message}`, 'warning'); return null; }), loadPreferences().catch(() => null)]);
  state.settings = mergeSettings(preferences); applyPreferences();
  const persistence = await requestPersistentStorage();
  if (persistence.supported && !persistence.persistent) $('#storage-status').textContent = 'Storage not persistent';
  if (stored?.documents?.length) {
    state.documents = stored.documents.map(doc => ({ ...doc, citationLibrary: doc.citationLibrary || parseCslYaml(splitFrontmatter(doc.content).yaml), citationStyle: doc.citationStyle || 'apa', history: doc.history || createHistory(doc.content) }));
    state.activeId = state.documents.some(doc => doc.id === stored.activeId) ? stored.activeId : state.documents[0].id;
    state.mode = ['interactive','source','split'].includes(stored.mode) ? stored.mode : 'interactive';
    renderDocument({ focus: true });
    setStatus('Previous session restored', 'saved');
  } else renderDocument();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register(new URL('./service-worker.js', location.href)).catch(() => {});
  }
  if (navigator.storage?.estimate) {
    const estimate = await getStorageEstimate();
    if (estimate?.quota && estimate.usage / estimate.quota > 0.85) showToast('Browser storage usage is high. Export a recovery backup.', 'warning');
  }
}

export { initialize };
