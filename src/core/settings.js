export const DEFAULT_SETTINGS = {
  theme: 'system',
  autosaveDelay: 5000,
  spellcheck: true,
  syncScroll: true,
  sidebarVisible: true,
  bodyFont: 'Georgia, serif',
  fontSize: 17,
  lineHeight: 1.72,
  maxWidth: 820
};

export function mergeSettings(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...DEFAULT_SETTINGS };
  const normalized = { ...value };
  // Older releases exposed an Interactive Markdown auto-conversion toggle.
  // The feature is intentionally removed; ignore this legacy preference.
  delete normalized.automaticMarkdown;
  return { ...DEFAULT_SETTINGS, ...normalized };
}

export function validateSettingsImport(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Settings file must contain a JSON object.');
  const allowed = new Set(Object.keys(DEFAULT_SETTINGS));
  const entries = Object.entries(value);
  if (!entries.length || entries.some(([key]) => !allowed.has(key) && key !== 'automaticMarkdown')) throw new Error('Settings file contains unknown or unsupported fields.');
  return mergeSettings(value);
}
