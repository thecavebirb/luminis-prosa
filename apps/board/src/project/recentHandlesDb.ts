const DB_NAME = "luminis-board-handles";
const STORE_NAME = "handles";
const DB_VERSION = 1;

export interface PersistableHandle {
  name: string;
  kind: "file" | "directory";
  queryPermission?: (descriptor?: {
    mode?: "read" | "readwrite";
  }) => Promise<"granted" | "denied" | "prompt">;
  requestPermission?: (descriptor?: {
    mode?: "read" | "readwrite";
  }) => Promise<"granted" | "denied" | "prompt">;
}

function openHandlesDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveRecentHandle(
  key: string,
  handle: PersistableHandle
): Promise<boolean> {
  const db = await openHandlesDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(handle, key);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
      tx.onabort = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function loadRecentHandle<T extends PersistableHandle>(
  key: string
): Promise<T | null> {
  const db = await openHandlesDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as T | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function deleteRecentHandle(key: string): Promise<void> {
  const db = await openHandlesDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function ensureHandlePermission(
  handle: PersistableHandle,
  preferredMode: "read" | "readwrite" = "readwrite"
): Promise<"readwrite" | "read" | null> {
  const modes: ("readwrite" | "read")[] =
    preferredMode === "readwrite" ? ["readwrite", "read"] : ["read"];

  for (const mode of modes) {
    try {
      if (typeof handle.queryPermission === "function") {
        const current = await handle.queryPermission({ mode });
        if (current === "granted") return mode;
      }
      if (typeof handle.requestPermission === "function") {
        const requested = await handle.requestPermission({ mode });
        if (requested === "granted") return mode;
      } else {
        // Older/polyfilled handles without permission query methods
        return mode;
      }
    } catch {
      // Try next mode (e.g. read-only fallback)
    }
  }
  return null;
}
