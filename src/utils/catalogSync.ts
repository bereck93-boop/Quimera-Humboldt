import { doc, setDoc } from 'firebase/firestore';
import {
  db,
  auth,
  handleFirestoreError,
  OperationType,
  sanitizeForFirestore,
  isPermissionDeniedError,
} from '../firebase';

export type CatalogId =
  | 'departamentos'
  | 'contratistas_empresas'
  | 'extras_dependencias'
  | 'materiales_descripciones';

export type CatalogRecordItem = Record<string, any>;

export const CATALOG_LOCAL_STORAGE_KEYS: Record<CatalogId, string> = {
  departamentos: 'colaboradores_departamentos_db',
  contratistas_empresas: 'contratistas_empresas_db',
  extras_dependencias: 'extras_dependencias_db',
  materiales_descripciones: 'materiales_descripciones_db',
};

export const CATALOG_SYNC_EVENT = 'quimera-catalog-updated';

function sanitizeCatalogItems(catalogId: CatalogId, items: CatalogRecordItem[]): CatalogRecordItem[] {
  if (!Array.isArray(items)) return [];
  if (catalogId === 'materiales_descripciones') {
    return items
      .filter((it) => it && typeof it.texto === 'string' && it.texto.trim().length > 0)
      .slice(0, 500)
      .map((it) => ({
        id: String(it.id || Date.now()),
        texto: String(it.texto).trim().toUpperCase(),
        categoria: it.categoria === 'Egreso' ? 'Egreso' : 'Ingreso',
      }));
  }
  return items
    .filter((it) => it && typeof it.nombre === 'string' && it.nombre.trim().length > 0)
    .slice(0, 500)
    .map((it) => ({
      id: String(it.id || Date.now()),
      nombre: String(it.nombre).trim().toUpperCase(),
    }));
}

export function applyCloudCatalogToLocal(catalogId: CatalogId, items: CatalogRecordItem[]) {
  const key = CATALOG_LOCAL_STORAGE_KEYS[catalogId];
  if (!key) return;
  const cleanItems = sanitizeCatalogItems(catalogId, items);
  try {
    localStorage.setItem(key, JSON.stringify(cleanItems));
  } catch (e) {
    console.warn(`Could not cache catalog ${catalogId} in localStorage:`, e);
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(CATALOG_SYNC_EVENT, {
        detail: { catalogId, items: cleanItems },
      })
    );
  }
}

export function readLocalCatalog(catalogId: CatalogId): CatalogRecordItem[] {
  const key = CATALOG_LOCAL_STORAGE_KEYS[catalogId];
  if (!key) return [];
  try {
    const raw =
      localStorage.getItem(key) ||
      (catalogId === 'contratistas_empresas'
        ? localStorage.getItem('contratistas_motivos_db')
        : null);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    if (catalogId === 'materiales_descripciones') {
      return parsed.filter(
        (item) =>
          item &&
          typeof item.texto === 'string' &&
          !/^desc-[1-7]$/.test(String(item.id || ''))
      );
    }
    return parsed.filter(
      (item) =>
        item &&
        typeof item.nombre === 'string' &&
        item.id !== '1' &&
        item.id !== '2' &&
        item.id !== '3' &&
        item.id !== '4' &&
        item.id !== '5'
    );
  } catch {
    return [];
  }
}

export async function saveCatalogListToCloud(
  catalogId: CatalogId,
  items: CatalogRecordItem[]
): Promise<void> {
  const cleanItems = sanitizeCatalogItems(catalogId, items);
  applyCloudCatalogToLocal(catalogId, cleanItems);

  if (!auth.currentUser) return;
  const path = `catalog_lists/${catalogId}`;
  try {
    await setDoc(
      doc(db, 'catalog_lists', catalogId),
      sanitizeForFirestore({
        id: catalogId,
        items: cleanItems,
        updatedAt: Date.now(),
        updatedByUid: auth.currentUser.uid,
      })
    );
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
    console.warn(`Error saving catalog_lists/${catalogId}:`, err);
  }
}
