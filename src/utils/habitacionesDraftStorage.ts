import type { DirectoryItem, HabitacionRecord } from "../types";

export type HabitacionDraftOrigin =
  | "main_habitaciones"
  | "standalone_habitaciones"
  | "scanner_habitaciones"
  | "standalone_scanner_habitaciones";

export interface HabitacionDirectScannerSession {
  habitacion: string;
  piso: number;
  startTime: string;
  sessionId: number;
}

export interface HabitacionFormItemState {
  existencia?: "SI" | "NO";
  hasNovedad: boolean;
  hasObservacion: boolean;
  novedadTexto: string;
  observacionTexto: string;
}

export interface HabitacionDraftMeta {
  id: "active";
  origin: HabitacionDraftOrigin;
  isExpanded: boolean;
  startedHabitacion: string | null;
  startedPiso: number | null;
  startTime: string;
  formResponsable: string;
  formResponsableAmaDeLlaves: string;
  formItems: Record<string, HabitacionFormItemState>;
  directScannerSession: HabitacionDirectScannerSession | null;
  updatedAt: number;
}

export interface HabitacionDraftData extends HabitacionDraftMeta {
  itemPhotos: Record<string, (string | null)[]>;
}

export interface PendingHabitacionSubmission {
  id: string;
  record: HabitacionRecord;
  createdAt: number;
}

const DB_NAME = "habitaciones_offline_storage_v1";
const DB_VERSION = 1;
const STORE_DRAFTS = "drafts";
const STORE_PENDING = "pending_submissions";

export const HABITACIONES_DRAFT_META_KEY = "habitaciones_form_draft_meta_v1";
const HABITACIONES_DIR_CACHE_KEY = "habitaciones_directory_cache_v1";

export function hasActiveHabitacionMeta(meta: HabitacionDraftMeta | null | undefined): boolean {
  if (!meta) return false;
  if (meta.directScannerSession) return true;
  return Boolean(meta.startedHabitacion);
}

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
        console.warn("IndexedDB unavailable for habitaciones offline storage:", request.error);
        resolve(null);
      };
      request.onblocked = () => resolve(null);
    } catch (err) {
      console.warn("IndexedDB open error:", err);
      resolve(null);
    }
  });

  return dbPromise;
}

export function loadHabitacionesDraftMeta(): HabitacionDraftMeta | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(HABITACIONES_DRAFT_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as HabitacionDraftMeta;
    if (!parsed || typeof parsed !== "object") return null;
    if (!hasActiveHabitacionMeta(parsed)) return null;
    return {
      ...parsed,
      id: "active",
      isExpanded: Boolean(parsed.isExpanded),
      startedHabitacion: typeof parsed.startedHabitacion === "string" ? parsed.startedHabitacion : null,
      startedPiso: typeof parsed.startedPiso === "number" ? parsed.startedPiso : null,
      startTime: typeof parsed.startTime === "string" ? parsed.startTime : "",
      formResponsable: typeof parsed.formResponsable === "string" ? parsed.formResponsable : "",
      formResponsableAmaDeLlaves:
        typeof parsed.formResponsableAmaDeLlaves === "string"
          ? parsed.formResponsableAmaDeLlaves
          : "",
      formItems: parsed.formItems && typeof parsed.formItems === "object" ? parsed.formItems : {},
      directScannerSession: parsed.directScannerSession || null,
    };
  } catch (err) {
    console.warn("Error reading habitaciones draft meta:", err);
    return null;
  }
}

export function saveHabitacionesDraftMeta(meta: HabitacionDraftMeta): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      HABITACIONES_DRAFT_META_KEY,
      JSON.stringify({
        id: "active",
        origin: meta.origin,
        isExpanded: meta.isExpanded,
        startedHabitacion: meta.startedHabitacion,
        startedPiso: meta.startedPiso,
        startTime: meta.startTime,
        formResponsable: meta.formResponsable,
        formResponsableAmaDeLlaves: meta.formResponsableAmaDeLlaves,
        formItems: meta.formItems,
        directScannerSession: meta.directScannerSession,
        updatedAt: meta.updatedAt || Date.now(),
      })
    );
  } catch (err) {
    console.warn("Error saving habitaciones draft meta:", err);
  }
}

export function saveHabitacionesDraft(data: HabitacionDraftData): Promise<void> {
  saveHabitacionesDraftMeta(data);

  const normalizedPhotos: Record<string, (string | null)[]> = {};
  if (data.itemPhotos && typeof data.itemPhotos === "object") {
    Object.entries(data.itemPhotos).forEach(([key, val]) => {
      if (Array.isArray(val)) {
        normalizedPhotos[key] = val.map((p) => (typeof p === "string" && p.trim() ? p : null));
      }
    });
  }

  const payload: HabitacionDraftData = {
    id: "active",
    origin: data.origin,
    isExpanded: data.isExpanded,
    startedHabitacion: data.startedHabitacion,
    startedPiso: data.startedPiso,
    startTime: data.startTime,
    formResponsable: data.formResponsable,
    formResponsableAmaDeLlaves: data.formResponsableAmaDeLlaves,
    formItems: data.formItems,
    directScannerSession: data.directScannerSession,
    itemPhotos: normalizedPhotos,
    updatedAt: data.updatedAt || Date.now(),
  };

  idbWriteChain = idbWriteChain
    .then(async () => {
      const db = await openOfflineDb();
      if (!db) return;
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_DRAFTS, "readwrite");
          tx.objectStore(STORE_DRAFTS).put(payload);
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

export async function loadHabitacionesDraft(): Promise<HabitacionDraftData | null> {
  const db = await openOfflineDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_DRAFTS, "readonly");
      const req = tx.objectStore(STORE_DRAFTS).get("active");
      req.onsuccess = () => {
        const result = req.result as HabitacionDraftData | undefined;
        if (!result || !hasActiveHabitacionMeta(result)) {
          resolve(null);
          return;
        }
        resolve({
          ...result,
          id: "active",
          isExpanded: Boolean(result.isExpanded),
          startedHabitacion: typeof result.startedHabitacion === "string" ? result.startedHabitacion : null,
          startedPiso: typeof result.startedPiso === "number" ? result.startedPiso : null,
          startTime: typeof result.startTime === "string" ? result.startTime : "",
          formResponsable: typeof result.formResponsable === "string" ? result.formResponsable : "",
          formResponsableAmaDeLlaves:
            typeof result.formResponsableAmaDeLlaves === "string"
              ? result.formResponsableAmaDeLlaves
              : "",
          formItems: result.formItems && typeof result.formItems === "object" ? result.formItems : {},
          directScannerSession: result.directScannerSession || null,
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

export function clearHabitacionesDraft(): Promise<void> {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(HABITACIONES_DRAFT_META_KEY);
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
          tx.objectStore(STORE_DRAFTS).delete("active");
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

export function cacheHabitacionesDirectory(items: DirectoryItem[]): void {
  if (typeof window === "undefined" || !Array.isArray(items) || items.length === 0) return;
  try {
    const minimal = items
      .filter((i) => i && !i.isDeleted && i.nombre)
      .map((i) => ({ id: i.id, nombre: i.nombre }));
    if (minimal.length > 0) {
      window.localStorage.setItem(HABITACIONES_DIR_CACHE_KEY, JSON.stringify(minimal));
    }
  } catch {
    // ignore quota errors
  }
}

export function loadCachedHabitacionesDirectory(): DirectoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HABITACIONES_DIR_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function enqueuePendingHabitacion(record: HabitacionRecord): Promise<void> {
  const db = await openOfflineDb();
  if (!db) {
    throw new Error("No se pudo acceder al almacenamiento local para guardar la habitación offline.");
  }

  const entry: PendingHabitacionSubmission = {
    id: record.id as string,
    record: {
      ...record,
      timestamp: typeof record.timestamp === "number" ? record.timestamp : Date.now(),
    },
    createdAt: Date.now(),
  };

  await new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_PENDING, "readwrite");
      tx.objectStore(STORE_PENDING).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("Error guardando habitación offline."));
      tx.onabort = () => reject(new Error("Operación cancelada al guardar habitación offline."));
    } catch (err) {
      reject(err);
    }
  });
}

export async function getPendingHabitaciones(): Promise<PendingHabitacionSubmission[]> {
  const db = await openOfflineDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PENDING, "readonly");
      const req = tx.objectStore(STORE_PENDING).getAll();
      req.onsuccess = () => {
        const list = (req.result || []) as PendingHabitacionSubmission[];
        resolve(list.sort((a, b) => a.createdAt - b.createdAt));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function removePendingHabitacion(id: string): Promise<void> {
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

export async function syncPendingHabitaciones(
  uploadFn: (record: HabitacionRecord) => Promise<void>
): Promise<number> {
  if (isSyncingPending) return 0;
  if (typeof navigator !== "undefined" && !navigator.onLine) return 0;

  isSyncingPending = true;
  let syncedCount = 0;
  try {
    const pending = await getPendingHabitaciones();
    for (const item of pending) {
      try {
        await uploadFn(item.record);
        await removePendingHabitacion(item.id);
        syncedCount++;
      } catch (err) {
        const msg = String((err as any)?.message || err || "").toLowerCase();
        if (
          (typeof navigator !== "undefined" && !navigator.onLine) ||
          err instanceof TypeError ||
          msg.includes("failed to fetch") ||
          msg.includes("networkerror") ||
          msg.includes("offline")
        ) {
          break;
        }
        console.warn("Could not sync pending habitacion:", item.id, err);
      }
    }
  } finally {
    isSyncingPending = false;
  }
  return syncedCount;
}
