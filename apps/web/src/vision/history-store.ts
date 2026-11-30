import type { Detection } from './model.ts';
import { ObjectHistory } from './tracking.ts';
export type HistorySession = {
  id: string;
  name: string;
  source: 'image' | 'video' | 'camera';
  created: number;
  updated: number;
  frames: number;
  imageThreshold?: number;
};
export type HistoryEvent =
  | {
      kind: 'frame' | 'image';
      time: number;
      width: number;
      height: number;
      threshold: number;
      allowEqual?: boolean;
      detections: Detection[];
    }
  | { kind: 'break' | 'finish' };
type Entry = { session: string; seq: number; event: HistoryEvent };
let dbPromise: Promise<IDBDatabase> | undefined;
function db() {
  return (dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('visionlab-object-history', 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      d.createObjectStore('sessions', { keyPath: 'id' });
      d.createObjectStore('events', { keyPath: ['session', 'seq'] });
    };
    req.onsuccess = () => {
      const d = req.result;
      d.onversionchange = () => {
        d.close();
        dbPromise = undefined;
      };
      resolve(d);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('History database blocked'));
  }).catch((e) => {
    dbPromise = undefined;
    throw e;
  }));
}
function done(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () =>
      reject(tx.error ?? new Error('History transaction aborted'));
    tx.onerror = () =>
      reject(tx.error ?? new Error('History transaction failed'));
  });
}
function request<T>(req: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
const range = (id: string) =>
  IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]);
export function newHistorySession(
  name: string,
  source: HistorySession['source'],
): HistorySession {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  return {
    id,
    name,
    source,
    created: Date.now(),
    updated: Date.now(),
    frames: 0,
  };
}
/** One atomic metadata + event write; no images, video or audio are persisted. */
export async function appendHistory(
  session: HistorySession,
  seq: number,
  event: HistoryEvent,
) {
  const d = await db(),
    tx = d.transaction(['sessions', 'events'], 'readwrite');
  const committed = done(tx);
  tx.objectStore('sessions').put(session);
  tx.objectStore('events').put({
    session: session.id,
    seq,
    event,
  } satisfies Entry);
  await committed;
}
export async function listHistory() {
  const d = await db();
  const rows = await request<HistorySession[]>(
    d.transaction('sessions').objectStore('sessions').getAll(),
  );
  return rows.sort((a, b) => b.updated - a.updated);
}
export type ObservationPolicy = 'all' | 'none' | { track: string };
function createHistory(policy: ObservationPolicy) {
  return new ObjectHistory(
    2,
    (id) =>
      policy === 'all' || (typeof policy === 'object' && policy.track === id),
  );
}
function applyEvent(history: ObjectHistory, event: HistoryEvent) {
  if (event.kind === 'frame')
    history.update(
      event.detections,
      event.time,
      event.width,
      event.height,
      event.threshold,
      event.allowEqual,
    );
  else if (event.kind === 'image')
    history.replaceImage(event.detections, event.width, event.height);
  else if (event.kind === 'break') history.discontinuity();
  else history.finish();
}
export function replayHistory(
  events: readonly HistoryEvent[],
  policy: ObservationPolicy = 'all',
) {
  const history = createHistory(policy);
  for (const event of events) applyEvent(history, event);
  history.finish();
  return history;
}
/** Cursor replay never materializes the complete event log in memory. Selected-track
 * queries retain only the requested observations; complete JSON export is explicit. */
export async function readHistory(
  id: string,
  policy: ObservationPolicy = 'all',
  signal?: AbortSignal,
) {
  const d = await db();
  signal?.throwIfAborted();
  const history = createHistory(policy),
    tx = d.transaction('events', 'readonly');
  await new Promise<void>((resolve, reject) => {
    let failure: unknown;
    const abort = () => {
      failure = signal?.reason ?? new DOMException('Cancelled', 'AbortError');
      try {
        tx.abort();
      } catch {
        reject(failure);
      }
    };
    signal?.addEventListener('abort', abort, { once: true });
    const cleanup = () => signal?.removeEventListener('abort', abort);
    tx.oncomplete = () => {
      cleanup();
      resolve();
    };
    tx.onabort = () => {
      cleanup();
      reject(failure ?? tx.error ?? new Error('History read aborted'));
    };
    const cursor = tx.objectStore('events').openCursor(range(id));
    cursor.onsuccess = () => {
      try {
        signal?.throwIfAborted();
        const row = cursor.result;
        if (!row) return;
        applyEvent(history, (row.value as Entry).event);
        row.continue();
      } catch (e) {
        failure = e;
        tx.abort();
      }
    };
    cursor.onerror = () => {
      failure = cursor.error;
    };
  });
  history.finish();
  return history;
}
export async function deleteHistory(id: string) {
  const d = await db(),
    tx = d.transaction(['sessions', 'events'], 'readwrite'),
    committed = done(tx);
  tx.objectStore('sessions').delete(id);
  tx.objectStore('events').delete(range(id));
  await committed;
}
