const DB_NAME = 'pandoc-markdown-editor';
const DB_VERSION = 1;
let dbPromise;

function openDatabase() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) return reject(new Error('IndexedDB is unavailable in this browser.'));
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('session')) db.createObjectStore('session');
      if (!db.objectStoreNames.contains('preferences')) db.createObjectStore('preferences');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open browser storage.'));
    request.onblocked = () => reject(new Error('Browser storage upgrade is blocked by another open editor tab.'));
  });
  return dbPromise;
}

async function request(store, mode, action) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const result = action(tx.objectStore(store));
    tx.oncomplete = () => resolve(result?.result);
    tx.onerror = () => reject(tx.error || new Error('Browser storage operation failed.'));
    tx.onabort = () => reject(tx.error || new Error('Browser storage operation was aborted.'));
  });
}

export const saveSession = session => request('session', 'readwrite', store => store.put(session, 'current'));
export const loadSession = () => request('session', 'readonly', store => store.get('current'));
export const clearSession = () => request('session', 'readwrite', store => store.delete('current'));
export const savePreferences = prefs => request('preferences', 'readwrite', store => store.put(prefs, 'current'));
export const loadPreferences = () => request('preferences', 'readonly', store => store.get('current'));

export async function requestPersistentStorage() {
  if (!navigator.storage?.persist) return { supported: false, persistent: false };
  try { return { supported: true, persistent: await navigator.storage.persist() }; }
  catch { return { supported: true, persistent: false }; }
}

export async function getStorageEstimate() {
  try { return await navigator.storage?.estimate?.() ?? null; }
  catch { return null; }
}

export async function deleteDatabase() {
  const db = await openDatabase();
  db.close();
  dbPromise = null;
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = resolve;
    req.onerror = () => reject(req.error);
  });
}
