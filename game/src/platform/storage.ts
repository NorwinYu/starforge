/**
 * Save games and other blobs. IndexedDB holds more than localStorage does; where it is unavailable
 * (private windows, some embedded browsers) the game still works, it just remembers less.
 */
export interface Store {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
  readonly kind: 'indexeddb' | 'localstorage' | 'memory';
}

const DB = 'starforge';
const STORE = 'kv';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('indexedDB.open failed'));
    req.onblocked = () => reject(new Error('indexedDB.open blocked'));
  });
}

function idbStore(db: IDBDatabase): Store {
  return {
    kind: 'indexeddb',
    get(key) {
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readonly');
        const req = tx.objectStore(STORE).get(key);
        req.onsuccess = () => resolve((req.result as string | undefined) ?? null);
        req.onerror = () => reject(req.error ?? new Error('indexedDB get failed'));
      });
    },
    set(key, value) {
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('indexedDB put failed'));
        tx.onabort = () => reject(tx.error ?? new Error('indexedDB put aborted'));
      });
    },
    remove(key) {
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('indexedDB delete failed'));
        tx.onabort = () => reject(tx.error ?? new Error('indexedDB delete aborted'));
      });
    },
  };
}

function localStore(): Store {
  return {
    kind: 'localstorage',
    async get(key) {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    async set(key, value) {
      try {
        localStorage.setItem(key, value);
      } catch {
        /* A full quota: the session goes on, it just is not remembered. */
      }
    },
    async remove(key) {
      try {
        localStorage.removeItem(key);
      } catch {
        /* Nothing to do. */
      }
    },
  };
}

function memoryStore(): Store {
  const map = new Map<string, string>();
  return {
    kind: 'memory',
    async get(key) {
      return map.get(key) ?? null;
    },
    async set(key, value) {
      map.set(key, value);
    },
    async remove(key) {
      map.delete(key);
    },
  };
}

/** The best store this browser offers. Never rejects: it falls back instead. */
export async function createStore(): Promise<Store> {
  try {
    if (typeof indexedDB === 'undefined') throw new Error('no indexedDB');
    return idbStore(await openDb());
  } catch {
    try {
      localStorage.setItem('starforge.probe', '1');
      localStorage.removeItem('starforge.probe');
      return localStore();
    } catch {
      return memoryStore();
    }
  }
}
