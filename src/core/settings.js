export const DEFAULT_SETTINGS = {
  theme: 'system',
  autosaveDelay: 5000,
  spellcheck: true,
  bodyFont: 'Georgia, serif',
  fontSize: 17,
  lineHeight: 1.72,
  maxWidth: 820
};

// These preferences belonged to removed UI features. Accept them in older
// settings files, but do not carry them into the current settings object.
const LEGACY_SETTING_KEYS = new Set(['automaticMarkdown', 'syncScroll', 'sidebarVisible']);

export function mergeSettings(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...DEFAULT_SETTINGS };
  const current = Object.fromEntries(
    Object.entries(value).filter(([key]) => Object.hasOwn(DEFAULT_SETTINGS, key))
  );
  return { ...DEFAULT_SETTINGS, ...current };
}

export function validateSettingsImport(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Settings file must contain a JSON object.');
  const entries = Object.entries(value);
  if (!entries.length || entries.some(([key]) => !Object.hasOwn(DEFAULT_SETTINGS, key) && !LEGACY_SETTING_KEYS.has(key))) {
    throw new Error('Settings file contains unknown or unsupported fields.');
  }
  return mergeSettings(value);
}
