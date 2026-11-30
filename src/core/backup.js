import packageJson from '../../package.json' with { type: 'json' };

export const BACKUP_FORMAT = 'pandoc-markdown-editor-recovery';
export const BACKUP_VERSION = 1;

export function buildBackup(session, exportedAt = new Date().toISOString()) {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt,
    applicationVersion: packageJson.version,
    session
  };
}

export function validateBackup(value) {
  if (!value || typeof value !== 'object') throw new Error('The selected file is not a valid recovery backup.');
  if (value.format !== BACKUP_FORMAT) throw new Error('This file is not a Pandoc Markdown Editor recovery backup.');
  if (value.version !== BACKUP_VERSION) throw new Error(`Unsupported recovery backup version: ${value.version ?? 'unknown'}.`);
  const session = value.session;
  if (!session || !Array.isArray(session.documents) || !session.documents.every(doc => doc && typeof doc.id === 'string' && typeof doc.content === 'string')) {
    throw new Error('The recovery backup is missing required document data.');
  }
  if (session.documents.length > 100) throw new Error('The backup contains an unusually large number of documents.');
  return session;
}
