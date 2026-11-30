import { splitFrontmatter, splitTopLevelYamlEntries } from './metadata.js';

export const SECTION_NUMBERING_METADATA_KEY = 'markdown_editor_number_sections';

/** Read the editor-only section-numbering preference from document YAML. */
export function isSectionNumberingEnabled(markdown = '') {
  const { yaml } = splitFrontmatter(markdown);
  const entry = splitTopLevelYamlEntries(yaml).entries.find(item => item.key === SECTION_NUMBERING_METADATA_KEY);
  const value = String(entry?.value ?? '').trim().replace(/^['"]|['"]$/g, '');
  return /^(?:true|yes|on|1)$/i.test(value);
}
