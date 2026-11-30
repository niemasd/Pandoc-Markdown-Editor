export const uid = () => globalThis.crypto?.randomUUID?.() ?? `doc-${Date.now()}-${Math.random().toString(16).slice(2)}`;
export const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
export const decodeBase64Utf8 = value => {
  const bytes = Uint8Array.from(atob(value), c => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
};
export const encodeBase64Utf8 = value => {
  const bytes = new TextEncoder().encode(String(value));
  let binary = '';
  bytes.forEach(byte => binary += String.fromCharCode(byte));
  return btoa(binary);
};
export function safeUrl(value = '') {
  const text = String(value).trim();
  if (/^(javascript|vbscript):/i.test(text)) return '#blocked-url';
  if (/^data:/i.test(text) && !/^data:image\/(png|jpeg|gif|webp|svg\+xml);base64,/i.test(text)) return '#blocked-url';
  return text;
}
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
export function safeFilename(name) {
  const cleaned = String(name || 'untitled').normalize('NFKC').replace(/[\\/:*?"<>|\x00-\x1f]/g, '-').trim().replace(/[. ]+$/g, '');
  const stem = cleaned.replace(/\.md$/i, '') || 'untitled';
  return `${stem}.md`;
}
