'use strict';

// === STORAGE (IndexedDB & localStorage) ===
const DB_NAME = 'klavyk-db';
const STORE_NAME = 'recent-files';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'name' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveRecentFile(name, bytes, meta = {}) {
  try {
    const db = await openDb();
    const existing = await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(name);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({
      name,
      bytes: bytes.slice(),
      duration: meta.duration ?? existing?.duration ?? 0,
      trackCount: meta.trackCount ?? existing?.trackCount ?? 0,
      favorite: meta.favorite ?? existing?.favorite ?? false,
      addedAt: existing?.addedAt ?? Date.now(),
      lastOpened: meta.touchLastOpened === false ? (existing?.lastOpened ?? 0) : Date.now()
    });
  } catch (_) {}
}

async function loadRecentFiles() {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const items = (req.result || []).sort((a, b) => (b.lastOpened || b.addedAt || 0) - (a.lastOpened || a.addedAt || 0));
        resolve(items);
      };
      req.onerror = () => resolve([]);
    });
  } catch (_) {
    return [];
  }
}

async function setLibraryFavorite(name, favorite) {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(name);
    req.onsuccess = () => {
      if (req.result) {
        req.result.favorite = favorite;
        store.put(req.result);
      }
    };
  } catch (_) {}
}

async function deleteLibraryFile(name) {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(name);
  } catch (_) {}
}

async function clearLibraryFiles() {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
  } catch (_) {}
}

function saveSongPrefs(fileKey, prefs) {
  try {
    localStorage.setItem(`klavyk:prefs:${fileKey}`, JSON.stringify(prefs));
  } catch (_) {}
}

function loadSongPrefs(fileKey) {
  try {
    const raw = localStorage.getItem(`klavyk:prefs:${fileKey}`);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function saveLastOpened(info) {
  try {
    localStorage.setItem('klavyk:last-opened', JSON.stringify(info));
  } catch (_) {}
}

function loadLastOpened() {
  try {
    const raw = localStorage.getItem('klavyk:last-opened');
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function clearLastOpened() {
  try {
    localStorage.removeItem('klavyk:last-opened');
  } catch (_) {}
}

