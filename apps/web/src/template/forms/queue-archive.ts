import type { QueueJob } from './file-scheduler.ts';

/** A crashed or closed browser never resumes arbitrary side effects automatically. */
export function recoverQueue<T>(jobs: readonly QueueJob<T>[]): QueueJob<T>[] {
  const ids = new Set<string>();
  return jobs.map((job) => {
    if (
      !job.id ||
      ids.has(job.id) ||
      !Number.isFinite(job.priority) ||
      !Number.isSafeInteger(job.attempts) ||
      job.attempts < 0 ||
      !['ready', 'running', 'paused', 'done', 'error', 'cancelled'].includes(
        job.status,
      )
    )
      throw new Error('Invalid saved queue');
    ids.add(job.id);
    return job.status === 'running' || job.status === 'paused'
      ? {
          ...job,
          status: 'ready',
          progress: 0,
          result: undefined,
          error: undefined,
        }
      : { ...job };
  });
}
type Meta = Omit<QueueJob<File>, 'file' | 'progress'>;
type Stored = { key: string; revision: number; jobs: Meta[] };
type StoredFile = {
  key: string;
  file: Blob;
  name: string;
  lastModified: number;
};
export type QueueArchiveSnapshot = { revision: number; jobs: QueueJob<File>[] };
export function queueArchiveFingerprint(jobs: readonly QueueJob<File>[]) {
  return JSON.stringify(jobs.map(({ file, progress, ...job }) => job));
}
function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error('Storage request failed'));
  });
}
function complete(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () =>
      reject(tx.error ?? new Error('Storage transaction aborted'));
    tx.onerror = () =>
      reject(tx.error ?? new Error('Storage transaction failed'));
  });
}
function fileKey(key: string, id: string) {
  return JSON.stringify([key, id]);
}
async function openArchive(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined')
    throw new Error('IndexedDB is unavailable');
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('youtv-template-queue', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('queues', { keyPath: 'key' });
      req.result.createObjectStore('files', { keyPath: 'key' });
    };
    req.onerror = () =>
      reject(req.error ?? new Error('Could not open queue storage'));
    req.onblocked = () =>
      reject(new Error('Queue database upgrade is blocked'));
    req.onsuccess = () => resolve(req.result);
  });
}
export async function inspectQueueArchive(
  key: string,
): Promise<{ revision: number; count: number }> {
  const db = await openArchive();
  try {
    const tx = db.transaction('queues', 'readonly'),
      finished = complete(tx);
    void finished.catch(() => {});
    const saved = await request<Stored | undefined>(
      tx.objectStore('queues').get(key),
    );
    await finished;
    return { revision: saved?.revision ?? 0, count: saved?.jobs.length ?? 0 };
  } finally {
    db.close();
  }
}
/** Store blobs separately; changing job status never rewrites the file. CAS revision
 * prevents a second tab from silently overwriting a newer queue. */
export async function loadQueueArchive(
  key: string,
): Promise<QueueArchiveSnapshot> {
  const db = await openArchive();
  try {
    const tx = db.transaction(['queues', 'files'], 'readonly'),
      finished = complete(tx);
    void finished.catch(() => {});
    const saved = await request<Stored | undefined>(
      tx.objectStore('queues').get(key),
    );
    if (!saved) {
      await finished;
      return { revision: 0, jobs: [] };
    }
    const jobs = await Promise.all(
      saved.jobs.map(async (meta) => {
        const entry = await request<StoredFile | undefined>(
          tx.objectStore('files').get(fileKey(key, meta.id)),
        );
        if (!entry || !(entry.file instanceof Blob))
          throw new Error('Saved queue file is missing');
        return {
          ...meta,
          progress:
            meta.status === 'done' ? 1 : meta.status === 'ready' ? 0 : null,
          file: new File([entry.file], entry.name, {
            type: entry.file.type,
            lastModified: entry.lastModified,
          }),
        };
      }),
    );
    await finished;
    return { revision: saved.revision, jobs: recoverQueue(jobs) };
  } finally {
    db.close();
  }
}
export async function saveQueueArchive(
  key: string,
  expectedRevision: number,
  jobs: readonly QueueJob<File>[],
): Promise<number> {
  if (!key.trim()) throw new Error('Queue storage key is required');
  recoverQueue(jobs);
  const db = await openArchive();
  try {
    const tx = db.transaction(['queues', 'files'], 'readwrite'),
      finished = complete(tx);
    void finished.catch(() => {});
    try {
      const queues = tx.objectStore('queues'),
        files = tx.objectStore('files');
      const current = await request<Stored | undefined>(queues.get(key));
      if ((current?.revision ?? 0) !== expectedRevision)
        throw new Error(
          'Saved queue changed in another tab; reload before saving',
        );
      const oldIds = new Set(current?.jobs.map((j) => j.id) ?? []),
        newIds = new Set(jobs.map((j) => j.id));
      const pending: Promise<unknown>[] = [];
      for (const id of oldIds)
        if (!newIds.has(id))
          pending.push(request(files.delete(fileKey(key, id))));
      for (const job of jobs)
        if (!oldIds.has(job.id))
          pending.push(
            request(
              files.put({
                key: fileKey(key, job.id),
                file: job.file,
                name: job.file.name,
                lastModified: job.file.lastModified,
              } satisfies StoredFile),
            ),
          );
      const revision = expectedRevision + 1;
      pending.push(
        request(
          queues.put({
            key,
            revision,
            jobs: jobs.map(({ file, progress, ...meta }) => meta),
          } satisfies Stored),
        ),
      );
      await Promise.all(pending);
      await finished;
      return revision;
    } catch (error) {
      try {
        tx.abort();
      } catch {}
      await finished.catch(() => {});
      throw error;
    }
  } finally {
    db.close();
  }
}
