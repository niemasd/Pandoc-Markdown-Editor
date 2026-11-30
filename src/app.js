import { markdownToHtml, htmlToMarkdown, findUnsupportedConstructs } from './core/markdown.js';
import { splitFrontmatter, readCommonMetadata, updateYamlFields, combineFrontmatter } from './core/metadata.js';
import { createHistory, pushHistory, undoHistory, redoHistory } from './core/history.js';
import { saveSession, loadSession, clearSession, savePreferences, loadPreferences, requestPersistentStorage, getStorageEstimate } from './core/storage.js';
import { buildBackup, validateBackup } from './core/backup.js';
import { DEFAULT_SETTINGS, mergeSettings, validateSettingsImport } from './core/settings.js';
import { uid, downloadBlob, safeFilename, escapeHtml, encodeBase64Utf8, decodeBase64Utf8 } from './core/utils.js';
import { PROJECT_LINKS } from './project-config.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const dialog = $('#app-dialog');
const fileInput = $('#file-input');
const imageInput = $('#image-input');
const backupInput = $('#backup-input');
const settingsInput = $('#settings-input');

const state = {
  documents: [], activeId: null, mode: 'interactive', settings: { ...DEFAULT_SETTINGS },
  focusMode: false, autosaveTimer: null, autosaveInProgress: false, lastSavedAt: null,
  storageAvailable: true, sidebarVisible: true, activePane: 'interactive',
  appVersion: '1.0.0', findTerm: '', findReplace: false
};

function currentDoc() { return state.documents.find(doc => doc.id === state.activeId) || null; }
function makeDocument(content = '', filename = 'untitled.md') {
  const { yaml } = splitFrontmatter(content);
  const metadata = readCommonMetadata(yaml);
  return {
    id: uid(), content, filename, title: metadata.title || filename.replace(/\.(md|markdown|txt)$/i, '') || 'Untitled',
    dirty: false, lastDownloadedAt: null, history: createHistory(content), citationLibrary: [], createdAt: new Date().toISOString()
  };
}

function makeShell() {
  $('#app').innerHTML = `
    <div class="application" id="application">
      <header class="topbar">
        <div class="brand-lockup"><span class="brand-mark">P</span><span class="brand-name">Pandoc Markdown Editor</span><span class="version-tag">1.0.0</span></div>
        <nav class="menu-bar" aria-label="Application menu">
          <button class="menu-trigger" data-menu="File">File</button>
          <button class="menu-trigger" data-menu="Edit">Edit</button>
          <button class="menu-trigger" data-menu="View">View</button>
          <button class="menu-trigger" data-menu="Insert">Insert</button>
          <button class="menu-trigger" data-menu="Format">Format</button>
          <button class="menu-trigger" data-menu="Tools">Tools</button>
          <button class="menu-trigger" data-menu="Help">Help</button>
          <button class="menu-trigger" data-menu="Settings">Settings</button>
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
          <select id="block-style" aria-label="Block style"><option value="p">Paragraph</option><option value="h1">Heading 1</option><option value="h2">Heading 2</option><option value="h3">Heading 3</option><option value="h4">Heading 4</option><option value="blockquote">Block quote</option><option value="pre">Code block</option></select>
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
          <section class="metadata-panel">
            <div class="panel-title"><span>Metadata</span><button class="quiet-button" id="metadata-advanced">YAML</button></div>
            <label>Title<input id="meta-title" placeholder="Document title" /></label>
            <label>Author<input id="meta-author" placeholder="Author name" /></label>
            <label>Date<input id="meta-date" placeholder="Date" /></label>
          </section>
          <section class="outline-panel"><div class="panel-title"><span>Outline</span><span class="muted-count" id="outline-count">0</span></div><div id="outline" class="outline-list"><div class="empty-outline">Headings appear here</div></div></section>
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
    ['New Document', 'new'], ['Open File…', 'open'], ['Open URL…', 'url'], ['Enter Markdown…', 'paste'], ['divider'], ['Download Markdown', 'download'], ['Close Document', 'close']
  ],
  Edit: [['Undo', 'undo'], ['Redo', 'redo'], ['divider'], ['Find', 'find'], ['Find and Replace', 'replace'], ['Select All', 'selectall']],
  View: [['Interactive Mode', 'mode-interactive'], ['Source Mode', 'mode-source'], ['Side-by-Side Mode', 'mode-split'], ['divider'], ['Toggle Sidebar', 'sidebar'], ['Focus Mode', 'focus']],
  Insert: [['Link…', 'link'], ['Image…', 'image'], ['Code Block', 'codeblock'], ['Table', 'table'], ['Horizontal Rule', 'hr'], ['divider'], ['Citation…', 'citation'], ['Footnote…', 'footnote'], ['Math…', 'math']],
  Format: [['Bold', 'bold'], ['Italic', 'italic'], ['Underline', 'underline'], ['Strikethrough', 'strikeThrough'], ['Inline Code', 'code'], ['Block Quote', 'quote']],
  Tools: [['Convert All Images to Base64', 'convert-images'], ['Issues and Compatibility', 'issues'], ['Export Recovery Backup', 'backup-export'], ['Import Recovery Backup…', 'backup-import']],
  Help: [['Keyboard Shortcuts', 'shortcuts'], ['About Pandoc Markdown Editor', 'about']],
  Settings: [['Preferences…', 'preferences'], ['Export Settings', 'settings-export'], ['Import Settings…', 'settings-import'], ['Backup & Restore', 'backup-settings']]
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
  const fields = doc ? readCommonMetadata(splitFrontmatter(doc.content).yaml) : { title: '', author: '', date: '' };
  $('#meta-title').value = fields.title;
  $('#meta-author').value = fields.author;
  $('#meta-date').value = fields.date;
  $('#meta-title').disabled = !doc; $('#meta-author').disabled = !doc; $('#meta-date').disabled = !doc;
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
  if (focus || state.mode === 'interactive' || state.mode === 'split') canvas.innerHTML = markdownToHtml(doc.content);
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
  renderTabs(); renderMetadata(); renderOutline(); renderIssues();
  updateSourceGutter();
  $('#document-canvas').spellcheck = Boolean(state.settings.spellcheck);
  setTimeout(() => { if (state.mode === 'interactive' && focus) canvas.focus(); }, 0);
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

function markdownDownload(doc = currentDoc()) {
  if (!doc) return;
  const meta = readCommonMetadata(splitFrontmatter(doc.content).yaml);
  const filename = safeFilename(meta.title || doc.filename || 'untitled.md');
  downloadBlob(new Blob([doc.content], { type: 'text/markdown;charset=utf-8' }), filename);
  doc.filename = filename; doc.dirty = false; doc.lastDownloadedAt = new Date().toISOString();
  renderTabs(); renderDocument();
  showToast(`Downloaded ${filename}`);
  scheduleAutosave();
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

function readVisualEditor() {
  const doc = currentDoc();
  if (!doc || state.mode === 'source') return;
  const body = htmlToMarkdown($('#document-canvas'));
  const { yaml } = splitFrontmatter(doc.content);
  const content = combineFrontmatter(yaml, body);
  if (content !== doc.content) updateDocumentContent(doc, content, { coalesce: true });
  if (state.mode === 'split') $('#source-editor').value = content;
  updateSourceGutter();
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
  dialog.innerHTML = `<form method="dialog"><div class="dialog-head"><h2>${escapeHtml(title)}</h2><button class="dialog-close" value="cancel">×</button></div><div class="dialog-content"><label class="dialog-label">${escapeHtml(label)}<input id="dialog-text" placeholder="${escapeHtml(placeholder)}" autofocus></label></div><div class="dialog-actions"><button class="secondary-button" value="cancel">Cancel</button><button class="primary-button" value="ok">Continue</button></div></form>`;
  dialog.showModal();
  return new Promise(resolve => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok' ? $('#dialog-text')?.value.trim() : null), { once: true });
    $('#dialog-text').focus();
  });
}

function showToast(message, type = 'normal') {
  let toast = $('#toast');
  if (!toast) { toast = document.createElement('div'); toast.id = 'toast'; toast.className = 'toast'; document.body.append(toast); }
  toast.className = `toast ${type}`; toast.textContent = message; toast.classList.add('visible');
  clearTimeout(toast.hideTimer); toast.hideTimer = setTimeout(() => toast.classList.remove('visible'), 3000);
}

function openYamlEditor() {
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

function applyMetadata() {
  const doc = currentDoc(); if (!doc) return;
  const { yaml, body } = splitFrontmatter(doc.content);
  const nextYaml = updateYamlFields(yaml, { title: $('#meta-title').value, author: $('#meta-author').value, date: $('#meta-date').value });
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
  openDialog('About Pandoc Markdown Editor', `<div class="about-mark"><span class="brand-mark large">P</span><div><strong>Pandoc Markdown Editor v1.0.0</strong><p>Browser-based editor for Pandoc Markdown.</p></div></div><dl class="about-details"><dt>Format</dt><dd>Pandoc Markdown</dd><dt>Version</dt><dd>1.0.0</dd><dt>Project</dt><dd>${repo}</dd><dt>Documentation</dt><dd>${docs}</dd><dt>License</dt><dd>${license}</dd><dt>Storage</dt><dd>Local browser storage</dd></dl>`, [{ label: 'Close', value: 'close', primary: true }]);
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
  const refs = [...doc.content.matchAll(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g)].filter(match => !match[2].startsWith('data:'));
  if (!refs.length) { showToast('No external image references found.'); return; }
  showToast(`Found ${refs.length} image reference(s). The batch conversion UI is not yet implemented.`, 'warning');
}

function handleAction(action) {
  $('#menu-popover').hidden = true;
  switch (action) {
    case 'new': newDocument(); break;
    case 'open': fileInput.click(); break;
    case 'url': openUrl(); break;
    case 'paste': enterMarkdown(); break;
    case 'download': markdownDownload(); break;
    case 'close': closeDocument(); break;
    case 'undo': undo(); break;
    case 'redo': redo(); break;
    case 'find': showFind(false); break;
    case 'replace': showFind(true); break;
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
    case 'citation': showToast('Citation workspace is planned; citation insertion is not yet implemented.', 'warning'); break;
    case 'footnote': showToast('Footnote editing is not yet implemented. Existing syntax is preserved where possible.', 'warning'); break;
    case 'math': showToast('Math source is preserved as a raw Pandoc construct in this build.', 'warning'); break;
    case 'bold': case 'italic': case 'underline': case 'strikeThrough': case 'code': case 'quote': executeCommand(action); break;
    case 'convert-images': convertImagesToBase64(); break;
    case 'issues': openIssues(); break;
    case 'backup-export': exportRecoveryBackup(); break;
    case 'backup-import': backupInput.click(); break;
    case 'backup-settings': openDialog('Backup & Restore', '<p>Export or import a complete recovery backup, including all open documents and their editing histories.</p>', [{ label: 'Export Recovery Backup', value: 'export', primary: true }, { label: 'Import Recovery Backup…', value: 'import' }, { label: 'Close', value: 'close' }]).then(value => { if (value === 'export') exportRecoveryBackup(); if (value === 'import') backupInput.click(); }); break;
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
  ['meta-title','meta-author','meta-date'].forEach(id => $(`#${id}`).addEventListener('change', applyMetadata));
  $('#issues-open').addEventListener('click', openIssues);
  $('#block-style').addEventListener('change', event => {
    const value = event.target.value;
    if (value.startsWith('h')) document.execCommand('formatBlock', false, value);
    else if (value === 'blockquote') document.execCommand('formatBlock', false, 'blockquote');
    else if (value === 'pre') document.execCommand('formatBlock', false, 'pre');
    else document.execCommand('formatBlock', false, 'p');
    readVisualEditor();
  });
  $('#document-canvas').addEventListener('input', readVisualEditor);
  $('#source-editor').addEventListener('input', readSourceEditor);
  $('#source-editor').addEventListener('scroll', () => { $('#source-gutter').scrollTop = $('#source-editor').scrollTop; });
  $('#document-canvas').addEventListener('scroll', () => {});
  $('#document-canvas').addEventListener('paste', handlePaste);
  $('#document-canvas').addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (link) { event.preventDefault(); const href = link.getAttribute('href'); if (href && href !== '#blocked-url') window.open(href, '_blank', 'noopener,noreferrer'); return; }
    const raw = event.target.closest('[data-raw]'); if (raw) editRawNode(raw);
    const math = event.target.closest('[data-latex]'); if (math) editMathNode(math);
  });
  fileInput.addEventListener('change', () => { openFile(fileInput.files[0]); fileInput.value = ''; });
  imageInput.addEventListener('change', async () => { const file = imageInput.files[0]; if (!file) return; const data = await fileToDataUrl(file); insertImageMarkdown(file.name, data); imageInput.value = ''; });
  backupInput.addEventListener('change', () => { const file = backupInput.files[0]; if (file) importRecoveryBackup(file); backupInput.value = ''; });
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
async function editMathNode(node) {
  const original = decodeBase64Utf8(node.dataset.latex || '');
  const value = await askText('Edit LaTeX source', 'LaTeX', original);
  if (value == null) return;
  node.dataset.latex = encodeBase64Utf8(value); node.textContent = `$${value}$`; readVisualEditor();
}

async function initialize() {
  makeShell(); bindEvents();
  const [stored, preferences] = await Promise.all([loadSession().catch(error => { state.storageAvailable = false; showToast(`Browser recovery unavailable: ${error.message}`, 'warning'); return null; }), loadPreferences().catch(() => null)]);
  state.settings = mergeSettings(preferences); applyPreferences();
  const persistence = await requestPersistentStorage();
  if (persistence.supported && !persistence.persistent) $('#storage-status').textContent = 'Storage not persistent';
  if (stored?.documents?.length) {
    state.documents = stored.documents.map(doc => ({ ...doc, history: doc.history || createHistory(doc.content) }));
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
