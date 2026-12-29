import type { DirectoryItem, RecorridoCategoria, RecorridoRecord } from "../types";

export type RecorridoDraftOrigin =
  | "main_recorridos"
  | "standalone_recorridos"
  | "scanner_recorridos"
  | "standalone_scanner_recorridos";

export interface RecorridoDirectScannerSession {
  category: RecorridoCategoria;
  startTime: string;
  sessionId: number;
}

export interface RecorridoFormItemState {
  hasNovedad: boolean;
  hasObservacion: boolean;
  novedadTexto: string;
  observacionTexto: string;
}

export interface RecorridoDraftMeta {
  id: "active";
  origin: RecorridoDraftOrigin;
  expandedCategory: RecorridoCategoria | null;
  categoryStarted: Record<RecorridoCategoria, boolean>;
  categoryClosed: Record<RecorridoCategoria, boolean>;
  categoryStartTimes: Record<RecorridoCategoria, string>;
  categoryCloseTimes: Record<RecorridoCategoria, string>;
  formResponsable: string;
  formItems: Record<string, RecorridoFormItemState>;
  directScannerSession: RecorridoDirectScannerSession | null;
  updatedAt: number;
}

export interface RecorridoDraftData extends RecorridoDraftMeta {
  formPhotos: (string | null)[];
  itemPhotos?: Record<string, string | null>;
}

export interface PendingRecorridoSubmission {
  id: string;
  record: RecorridoRecord;
  createdAt: number;
}

const DB_NAME = "recorridos_offline_storage_v1";
const DB_VERSION = 1;
const STORE_DRAFTS = "drafts";
const STORE_PENDING = "pending_submissions";

export const RECORRIDOS_DRAFT_META_KEY = "recorridos_form_draft_meta_v1";
const RECORRIDOS_DIR_CACHE_KEY = "recorridos_directory_cache_v1";

export const EMPTY_CATEGORIES_BOOL: Record<RecorridoCategoria, boolean> = {
  TORRE: false,
  SALONES: false,
  "AREAS COMUNES": false,
  EXTERNO: false,
};

export const EMPTY_CATEGORIES_STR: Record<RecorridoCategoria, string> = {
  TORRE: "",
  SALONES: "",
  "AREAS COMUNES": "",
  EXTERNO: "",
};

export function hasActiveRecorridoMeta(meta: RecorridoDraftMeta | null | undefined): boolean {
  if (!meta) return false;
  if (meta.directScannerSession) return true;
  return Boolean(
    meta.categoryStarted?.TORRE ||
      meta.categoryStarted?.SALONES ||
      meta.categoryStarted?.["AREAS COMUNES"] ||
      meta.categoryStarted?.EXTERNO
  );
}

// ---------- IndexedDB helpers ----------
let dbPromise: Promise<IDBDatabase | null> | null = null;
let idbWriteChain: Promise<void> = Promise.resolve();
let isSyncingPending = false;

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
          db.createObjectStore(STORE_DRAFTS, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_PENDING)) {
          db.createObjectStore(STORE_PENDING, { keyPath: "id" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        console.warn("IndexedDB unavailable for recorridos offline storage:", request.error);
        resolve(null);
      };
      request.onblocked = () => {
        resolve(null);
      };
    } catch (err) {
      console.warn("IndexedDB open error:", err);
      resolve(null);
    }
  });

  return dbPromise;
}

// ---------- Synchronous metadata in localStorage ----------
export function loadRecorridosDraftMeta(): RecorridoDraftMeta | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(RECORRIDOS_DRAFT_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RecorridoDraftMeta;
    if (!parsed || typeof parsed !== "object") return null;
    if (!hasActiveRecorridoMeta(parsed)) return null;
    return {
      ...parsed,
      id: "active",
      categoryStarted: { ...EMPTY_CATEGORIES_BOOL, ...(parsed.categoryStarted || {}) },
      categoryClosed: { ...EMPTY_CATEGORIES_BOOL, ...(parsed.categoryClosed || {}) },
      categoryStartTimes: { ...EMPTY_CATEGORIES_STR, ...(parsed.categoryStartTimes || {}) },
      categoryCloseTimes: { ...EMPTY_CATEGORIES_STR, ...(parsed.categoryCloseTimes || {}) },
      formResponsable: typeof parsed.formResponsable === "string" ? parsed.formResponsable : "",
      formItems: parsed.formItems && typeof parsed.formItems === "object" ? parsed.formItems : {},
      directScannerSession: parsed.directScannerSession || null,
    };
  } catch (err) {
    console.warn("Error reading recorridos draft meta:", err);
    return null;
  }
}

export function saveRecorridosDraftMeta(meta: RecorridoDraftMeta): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      RECORRIDOS_DRAFT_META_KEY,
      JSON.stringify({
        id: "active",
        origin: meta.origin,
        expandedCategory: meta.expandedCategory,
        categoryStarted: meta.categoryStarted,
        categoryClosed: meta.categoryClosed,
        categoryStartTimes: meta.categoryStartTimes,
        categoryCloseTimes: meta.categoryCloseTimes,
        formResponsable: meta.formResponsable,
        formItems: meta.formItems,
        directScannerSession: meta.directScannerSession,
        updatedAt: meta.updatedAt || Date.now(),
      })
    );
  } catch (err) {
    console.warn("Error saving recorridos draft meta:", err);
  }
}

// ---------- Full draft (including up to 10 photos) in IndexedDB ----------
export function saveRecorridosDraft(data: RecorridoDraftData): Promise<void> {
  saveRecorridosDraftMeta(data);

  const payload: RecorridoDraftData = {
    id: "active",
    origin: data.origin,
    expandedCategory: data.expandedCategory,
    categoryStarted: data.categoryStarted,
    categoryClosed: data.categoryClosed,
    categoryStartTimes: data.categoryStartTimes,
    categoryCloseTimes: data.categoryCloseTimes,
    formResponsable: data.formResponsable,
    formItems: data.formItems,
    directScannerSession: data.directScannerSession,
    formPhotos: Array.isArray(data.formPhotos)
      ? Array.from({ length: 10 }, (_, idx) => data.formPhotos[idx] || null)
      : Array(10).fill(null),
    itemPhotos:
      data.itemPhotos && typeof data.itemPhotos === "object" ? { ...data.itemPhotos } : {},
    updatedAt: data.updatedAt || Date.now(),
  };

  idbWriteChain = idbWriteChain
    .then(async () => {
      const db = await openOfflineDb();
      if (!db) return;
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_DRAFTS, "readwrite");
          const store = tx.objectStore(STORE_DRAFTS);
          store.put(payload);
          tx.oncomplete = () => resolve();
          tx.onerror = () => {
            console.warn("Error writing recorridos draft to IndexedDB:", tx.error);
            resolve();
          };
          tx.onabort = () => resolve();
        } catch (err) {
          console.warn("IndexedDB draft write exception:", err);
          resolve();
        }
      });
    })
    .catch(() => {});

  return idbWriteChain;
}

export async function loadRecorridosDraft(): Promise<RecorridoDraftData | null> {
  const db = await openOfflineDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_DRAFTS, "readonly");
      const store = tx.objectStore(STORE_DRAFTS);
      const req = store.get("active");
      req.onsuccess = () => {
        const result = req.result as RecorridoDraftData | undefined;
        if (!result || !hasActiveRecorridoMeta(result)) {
          resolve(null);
          return;
        }
        resolve({
          ...result,
          id: "active",
          categoryStarted: { ...EMPTY_CATEGORIES_BOOL, ...(result.categoryStarted || {}) },
          categoryClosed: { ...EMPTY_CATEGORIES_BOOL, ...(result.categoryClosed || {}) },
          categoryStartTimes: { ...EMPTY_CATEGORIES_STR, ...(result.categoryStartTimes || {}) },
          categoryCloseTimes: { ...EMPTY_CATEGORIES_STR, ...(result.categoryCloseTimes || {}) },
          formResponsable: typeof result.formResponsable === "string" ? result.formResponsable : "",
          formItems: result.formItems && typeof result.formItems === "object" ? result.formItems : {},
          directScannerSession: result.directScannerSession || null,
          formPhotos: Array.isArray(result.formPhotos)
            ? Array.from({ length: 10 }, (_, idx) => result.formPhotos[idx] || null)
            : Array(10).fill(null),
          itemPhotos:
            result.itemPhotos && typeof result.itemPhotos === "object" ? result.itemPhotos : {},
        });
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function clearRecorridosDraft(): Promise<void> {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(RECORRIDOS_DRAFT_META_KEY);
    } catch {
      // ignore
    }
  }

  idbWriteChain = idbWriteChain
    .then(async () => {
      const db = await openOfflineDb();
      if (!db) return;
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_DRAFTS, "readwrite");
          const store = tx.objectStore(STORE_DRAFTS);
          store.delete("active");
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
          tx.onabort = () => resolve();
        } catch {
          resolve();
        }
      });
    })
    .catch(() => {});

  return idbWriteChain;
}

// ---------- Directory cache for offline Responsable autocomplete ----------
export function cacheRecorridosDirectory(items: DirectoryItem[]): void {
  if (typeof window === "undefined" || !Array.isArray(items) || items.length === 0) return;
  try {
    const minimal = items
      .filter((i) => i && !i.isDeleted && i.nombre)
      .map((i) => ({ id: i.id, nombre: i.nombre }));
    if (minimal.length > 0) {
      window.localStorage.setItem(RECORRIDOS_DIR_CACHE_KEY, JSON.stringify(minimal));
    }
  } catch {
    // ignore quota errors
  }
}

export function loadCachedRecorridosDirectory(): DirectoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECORRIDOS_DIR_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// ---------- Pending offline submissions queue ----------
export async function enqueuePendingRecorrido(record: RecorridoRecord): Promise<void> {
  const db = await openOfflineDb();
  if (!db) {
    throw new Error("No se pudo acceder al almacenamiento local para guardar el recorrido offline.");
  }

  const entry: PendingRecorridoSubmission = {
    id: record.id,
    record: {
      ...record,
      timestamp: typeof record.timestamp === "number" ? record.timestamp : Date.now(),
    },
    createdAt: Date.now(),
  };

  await new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_PENDING, "readwrite");
      const store = tx.objectStore(STORE_PENDING);
      store.put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("Error guardando recorrido offline."));
      tx.onabort = () => reject(new Error("Operación cancelada al guardar recorrido offline."));
    } catch (err) {
      reject(err);
    }
  });
}

export async function getPendingRecorridos(): Promise<PendingRecorridoSubmission[]> {
  const db = await openOfflineDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PENDING, "readonly");
      const store = tx.objectStore(STORE_PENDING);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result || []) as PendingRecorridoSubmission[];
        resolve(list.sort((a, b) => a.createdAt - b.createdAt));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function removePendingRecorrido(id: string): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_PENDING, "readwrite");
      tx.objectStore(STORE_PENDING).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function syncPendingRecorridos(
  uploadFn: (record: RecorridoRecord) => Promise<void>
): Promise<number> {
  if (isSyncingPending) return 0;
  if (typeof navigator !== "undefined" && !navigator.onLine) return 0;

  isSyncingPending = true;
  let syncedCount = 0;
  try {
    const pending = await getPendingRecorridos();
    for (const item of pending) {
      try {
        await uploadFn(item.record);
        await removePendingRecorrido(item.id);
        syncedCount++;
      } catch (err) {
        if (isNetworkOfflineError(err)) {
          // Stop trying until connectivity returns
          break;
        }
        console.warn("Could not sync pending recorrido:", item.id, err);
      }
    }
  } finally {
    isSyncingPending = false;
  }
  return syncedCount;
}

export function isNetworkOfflineError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  if (!err) return false;
  if (err instanceof TypeError) return true;
  const msg = String((err as any)?.message || err || "").toLowerCase();
  return (
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("network request failed") ||
    msg.includes("load failed") ||
    msg.includes("fetch failed") ||
    msg.includes("offline")
  );
}
