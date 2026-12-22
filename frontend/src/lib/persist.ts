/**
 * Offline copy of the signed-in user's data (spec R7).
 *
 * React Query's cache (server responses only: totals are the server's numbers, never
 * recomputed on the phone) is saved to IndexedDB and restored at launch, so every screen
 * can show its last data without internet. The server stays the real copy. The access
 * token lives only in memory and is never part of this cache.
 */
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";

const DB_NAME = "cashthenics";
const STORE = "kv";
const CACHE_KEY = "ct.query-cache";

/** Keep the copy as long as a session can last (refresh tokens live 30 days). */
export const OFFLINE_MAX_AGE = 30 * 24 * 60 * 60 * 1000;
/** Bump when API response shapes change, so an old copy is never shown in a new screen. */
export const OFFLINE_CACHE_VERSION = "1";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    dbPromise.catch(() => (dbPromise = null));
  }
  return dbPromise;
}

async function run<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = op(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** IndexedDB with errors swallowed: private browsing or a full disk must never break the app. */
const idbStorage = {
  getItem: async (key: string): Promise<string | null> => {
    try {
      return ((await run("readonly", (s) => s.get(key))) as string | undefined) ?? null;
    } catch {
      return null;
    }
  },
  setItem: async (key: string, value: string): Promise<void> => {
    try {
      await run("readwrite", (s) => s.put(value, key));
    } catch {
      /* not saved: the app still works online */
    }
  },
  removeItem: async (key: string): Promise<void> => {
    try {
      await run("readwrite", (s) => s.delete(key));
    } catch {
      /* nothing stored */
    }
  },
};

export const offlinePersister = createAsyncStoragePersister({ storage: idbStorage, key: CACHE_KEY, throttleTime: 1000 });

/** Delete the offline copy. Called on sign-out, account deletion and an expired session. */
export function clearOfflineCopy(): Promise<void> {
  return idbStorage.removeItem(CACHE_KEY);
}

/**
 * Ask the browser not to delete our storage when the phone is low on space. Without this,
 * a browser may evict all of a site's data at once. Chrome decides on its own (installed apps
 * are usually granted); it never shows the user a prompt. Asked once per sign-in.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export interface StorageStatus {
  persisted: boolean | null; // null: the browser can't say
  usageBytes: number | null;
}

export async function storageStatus(): Promise<StorageStatus> {
  try {
    const [persisted, estimate] = await Promise.all([
      navigator.storage?.persisted ? navigator.storage.persisted() : Promise.resolve(null),
      navigator.storage?.estimate ? navigator.storage.estimate() : Promise.resolve(null),
    ]);
    return { persisted, usageBytes: estimate?.usage ?? null };
  } catch {
    return { persisted: null, usageBytes: null };
  }
}
