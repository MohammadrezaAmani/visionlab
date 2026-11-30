import type { PhotoLibrary } from './photo-library.ts';
import type { PhotoResult } from './photo-catalog.ts';
let pending: Promise<IDBDatabase> | undefined;
function database() {
  return (pending ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('visionlab-photo-library', 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      d.createObjectStore('catalogs', { keyPath: 'id' });
      d.createObjectStore('summaries', { keyPath: 'id' });
      d.createObjectStore('photos', { keyPath: ['catalog', 'path'] });
    };
    req.onsuccess = () => {
      const d = req.result;
      d.onversionchange = () => {
        d.close();
        pending = undefined;
      };
      resolve(d);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(Error('Photo catalog database blocked'));
  }).catch((e) => {
    pending = undefined;
    throw e;
  }));
}
function request<T>(req: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function committed(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () =>
      reject(tx.error ?? Error('Photo catalog transaction aborted'));
    tx.onerror = () =>
      reject(tx.error ?? Error('Photo catalog transaction failed'));
  });
}
const range = (id: string) => IDBKeyRange.bound([id], [id, []], false, true);
type Stored = { catalog: string; path: string; row: PhotoResult };
export type PhotoLibrarySummary = {
  id: string;
  name: string;
  created: number;
  updated: number;
  count: number;
};
const summary = (library: PhotoLibrary): PhotoLibrarySummary => ({
  id: library.id,
  name: library.name,
  created: library.created,
  updated: Date.now(),
  count: library.sources.length,
});
export async function listPhotoLibraries() {
  const d = await database();
  return (
    await request<PhotoLibrarySummary[]>(
      d.transaction('summaries').objectStore('summaries').getAll(),
    )
  ).sort((a, b) => b.updated - a.updated);
}
export async function savePhotoLibrary(library: PhotoLibrary) {
  const d = await database(),
    tx = d.transaction(['catalogs', 'summaries'], 'readwrite'),
    done = committed(tx);
  tx.objectStore('catalogs').add(library);
  tx.objectStore('summaries').add(summary(library));
  await done;
}
const sourcePaths = new WeakMap<PhotoLibrary, Set<string>>();
export async function savePhotoResults(
  library: PhotoLibrary,
  rows: readonly PhotoResult[],
) {
  if (!rows.length) return;
  let paths = sourcePaths.get(library);
  if (!paths) {
    paths = new Set(library.sources.map((s) => s.path));
    sourcePaths.set(library, paths);
  }
  if (rows.some((r) => !paths.has(r.path)))
    throw Error('Photo is not in this catalog');
  const d = await database(),
    tx = d.transaction(['catalogs', 'photos', 'summaries'], 'readwrite'),
    done = committed(tx);
  const store = tx.objectStore('catalogs'),
    get = store.getKey(library.id);
  get.onsuccess = () => {
    if (!get.result) {
      tx.abort();
      return;
    }
    const photos = tx.objectStore('photos');
    for (const row of rows)
      photos.put({ catalog: library.id, path: row.path, row } satisfies Stored);
    tx.objectStore('summaries').put(summary(library));
  };
  await done;
}
export function savePhotoResult(library: PhotoLibrary, row: PhotoResult) {
  return savePhotoResults(library, [row]);
}
export async function readPhotoLibrary(id: string) {
  const d = await database(),
    tx = d.transaction(['catalogs', 'photos'], 'readonly'),
    done = committed(tx);
  const [library, items] = await Promise.all([
    request<PhotoLibrary | undefined>(tx.objectStore('catalogs').get(id)),
    request<Stored[]>(tx.objectStore('photos').getAll(range(id))),
    done,
  ]);
  if (!library) throw Error('Photo catalog not found');
  return { library, rows: items.map((i) => i.row) };
}
export async function deletePhotoLibrary(id: string) {
  const d = await database(),
    tx = d.transaction(['catalogs', 'photos', 'summaries'], 'readwrite'),
    done = committed(tx);
  tx.objectStore('catalogs').delete(id);
  tx.objectStore('summaries').delete(id);
  tx.objectStore('photos').delete(range(id));
  await done;
}
