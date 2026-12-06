// Web version only: keeps imported pictures/videos in the browser (IndexedDB) so they survive a reload.
// Also stores downloaded Bibles for the web version.
const DB = 'sanctuary-media';
const STORE = 'files';
const BIBLES = 'bibles';

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 2);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE);
      if (!r.result.objectStoreNames.contains(BIBLES)) r.result.createObjectStore(BIBLES);
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export async function putFile(id: string, file: Blob | string, store = STORE) {
  const db = await open();
  await new Promise<void>((res, rej) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(file, id);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export async function getFile<T = Blob>(id: string, store = STORE): Promise<T | null> {
  const db = await open();
  return new Promise((res) => {
    const r = db.transaction(store).objectStore(store).get(id);
    r.onsuccess = () => res((r.result as T) ?? null);
    r.onerror = () => res(null);
  });
}

export async function deleteFile(id: string, store = STORE) {
  const db = await open();
  await new Promise<void>((res) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(id);
    tx.oncomplete = () => res();
    tx.onerror = () => res();
  });
}

export const BIBLE_STORE = BIBLES;
