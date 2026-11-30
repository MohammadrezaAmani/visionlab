import { recoverQueue } from './queue-archive.ts';
import type { ProcessingContext } from './file-queue-model.ts';
export type QueueStatus =
  'ready' | 'running' | 'paused' | 'done' | 'error' | 'cancelled';
export type QueueJob<T> = {
  id: string;
  file: T;
  status: QueueStatus;
  priority: number;
  progress: number | null;
  attempts: number;
  result?: string;
  error?: string;
};
export type QueueProcessor<T> = (
  file: T,
  signal: AbortSignal,
  progress: (value: number | null) => void,
  context: ProcessingContext,
) => Promise<string | void>;
export function defaultConcurrency(cores: number | undefined) {
  return Math.max(
    1,
    Math.floor((Number.isFinite(cores) && cores! > 0 ? cores! : 2) / 2),
  );
}
/** One scheduler owns job identity, state transitions and AbortControllers.
 * Pausing is cooperative: a processor that doesn't call checkpoint completes
 * normally; pending jobs never launch while paused. */
export class FileScheduler<T> {
  private jobs: QueueJob<T>[] = [];
  private active = new Map<string, AbortController>();
  private listeners = new Set<() => void>();
  private paused = false;
  private started = false;
  private disposed = false;
  private limit: number;
  private processor: QueueProcessor<T>;
  private onComplete?: (file: T, result: string | void) => void;
  constructor(
    processor: QueueProcessor<T>,
    concurrency: number,
    onComplete?: (file: T, result: string | void) => void,
  ) {
    this.processor = processor;
    this.onComplete = onComplete;
    this.limit = this.validLimit(concurrency);
  }
  private validLimit(n: number) {
    if (!Number.isSafeInteger(n) || n < 1)
      throw new Error('Invalid concurrency');
    return n;
  }
  getSnapshot = () => this.jobs;
  /** Restore only into an empty, stopped scheduler. Interrupted jobs become ready. */
  restore(jobs: readonly QueueJob<T>[]) {
    if (this.jobs.length || this.active.size)
      throw new Error('Restore requires an empty stopped queue');
    this.started = false;
    this.paused = false;
    this.jobs = recoverQueue(jobs);
    this.emit();
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private emit() {
    this.jobs = [...this.jobs];
    for (const fn of [...this.listeners]) fn();
  }
  private patch(id: string, change: Partial<QueueJob<T>>) {
    this.jobs = this.jobs.map((j) => (j.id === id ? { ...j, ...change } : j));
    this.emit();
  }
  add(files: readonly T[], priority = 0) {
    const added = files.map((file) => ({
      id: crypto.randomUUID(),
      file,
      status: 'ready' as const,
      priority,
      progress: 0,
      attempts: 0,
    }));
    this.jobs = [...this.jobs, ...added];
    this.emit();
    this.pump();
    return added.map((j) => j.id);
  }
  remove(id: string) {
    if (this.active.has(id)) return false;
    this.jobs = this.jobs.filter((j) => j.id !== id);
    this.emit();
    return true;
  }
  reorder(id: string, target: string) {
    if (id === target) return;
    const next = [...this.jobs],
      i = next.findIndex((j) => j.id === id),
      j = next.findIndex((j) => j.id === target);
    if (i < 0 || j < 0) return;
    const [item] = next.splice(i, 1);
    next.splice(j, 0, item!);
    this.jobs = next;
    this.emit();
  }
  priority(id: string, priority: number) {
    if (!Number.isFinite(priority)) throw new Error('Invalid priority');
    this.patch(id, { priority });
    this.pump();
  }
  setConcurrency(n: number) {
    this.limit = this.validLimit(n);
    this.pump();
  }
  start() {
    if (this.disposed) return;
    this.started = true;
    this.paused = false;
    this.pump();
    this.emit();
  }
  pause() {
    this.paused = true;
    this.emit();
  }
  resume() {
    this.start();
  }
  isPaused() {
    return this.paused;
  }
  isRunning() {
    return this.active.size > 0;
  }
  cancel(id: string) {
    const job = this.jobs.find((j) => j.id === id);
    if (
      !job ||
      job.status === 'done' ||
      job.status === 'error' ||
      job.status === 'cancelled'
    )
      return;
    const controller = this.active.get(id);
    if (controller) controller.abort();
    else this.patch(id, { status: 'cancelled', progress: null });
  }
  cancelAll() {
    this.started = false;
    this.paused = false;
    for (const j of this.jobs) this.cancel(j.id);
    this.emit();
  }
  retry(id: string) {
    const job = this.jobs.find((j) => j.id === id);
    if (
      !job ||
      this.active.has(id) ||
      !['error', 'cancelled'].includes(job.status)
    )
      return;
    this.patch(id, {
      status: 'ready',
      progress: 0,
      error: undefined,
      result: undefined,
    });
    this.pump();
  }
  clearCompleted() {
    this.jobs = this.jobs.filter((j) => j.status !== 'done');
    this.emit();
  }
  dispose() {
    this.disposed = true;
    this.cancelAll();
    this.listeners.clear();
  }
  private pump() {
    if (this.disposed || !this.started || this.paused) return;
    while (this.active.size < this.limit) {
      const job = this.jobs
        .filter((j) => j.status === 'ready')
        .sort((a, b) => b.priority - a.priority)[0];
      if (!job) break;
      void this.execute(job);
    }
  }
  private async execute(job: QueueJob<T>) {
    const controller = new AbortController(),
      signal = controller.signal;
    this.active.set(job.id, controller);
    this.patch(job.id, {
      status: 'running',
      attempts: job.attempts + 1,
      progress: 0,
      error: undefined,
    });
    const checkpoint = async () => {
      signal.throwIfAborted();
      if (!this.paused) return;
      this.patch(job.id, { status: 'paused' });
      await new Promise<void>((resolve, reject) => {
        const finish = () => {
          unsubscribe();
          signal.removeEventListener('abort', abort);
        };
        const check = () => {
          if (!this.paused) {
            finish();
            resolve();
          }
        };
        const abort = () => {
          finish();
          reject(signal.reason);
        };
        const unsubscribe = this.subscribe(check);
        signal.addEventListener('abort', abort, { once: true });
        if (signal.aborted) abort();
        else check();
      });
      signal.throwIfAborted();
      this.patch(job.id, { status: 'running' });
    };
    try {
      const result = await this.processor(
        job.file,
        signal,
        (f) => {
          if (!signal.aborted && this.active.get(job.id) === controller)
            this.patch(job.id, {
              progress:
                f === null || !Number.isFinite(f)
                  ? null
                  : Math.max(0, Math.min(1, f)),
            });
        },
        { checkpoint },
      );
      signal.throwIfAborted();
      this.onComplete?.(job.file, result);
      this.patch(job.id, {
        status: 'done',
        result: result ?? undefined,
        progress: 1,
      });
    } catch (e) {
      this.patch(job.id, {
        status: signal.aborted ? 'cancelled' : 'error',
        progress: null,
        error: signal.aborted
          ? undefined
          : e instanceof Error
            ? e.message
            : String(e),
      });
    } finally {
      this.active.delete(job.id);
      this.emit();
      this.pump();
    }
  }
}
