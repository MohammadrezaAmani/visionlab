export type RemoteFacet = { value: string; count: number; label?: string };
export type RemoteFacets = Record<string, RemoteFacet[]>;
export type RemotePage<T> = {
  rows: T[];
  total?: number;
  nextCursor?: string;
  /** Opaque server snapshot token, not a client-generated version. */ snapshot?: string;
  /** Counts across the complete matching query, not the loaded page. */ facets?: RemoteFacets;
};
export function validateFacets(value: unknown): RemoteFacets | undefined {
  if (value === undefined) return undefined;
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid remote facets');
  return Object.fromEntries(
    Object.entries(value).map(([key, items]) => {
      const seen = new Set<string>();
      if (!Array.isArray(items)) throw new Error('Invalid remote facet values');
      return [
        key,
        items.map((item) => {
          if (
            !item ||
            typeof item.value !== 'string' ||
            seen.has(item.value) ||
            !Number.isSafeInteger(item.count) ||
            item.count < 0 ||
            (item.label !== undefined && typeof item.label !== 'string')
          )
            throw new Error('Invalid remote facet');
          seen.add(item.value);
          return {
            value: item.value,
            count: item.count,
            ...(item.label === undefined ? {} : { label: item.label }),
          };
        }),
      ];
    }),
  );
}
export function validatePage<T>(page: RemotePage<T>): RemotePage<T> {
  if (
    !page ||
    !Array.isArray(page.rows) ||
    (page.total !== undefined &&
      (!Number.isSafeInteger(page.total) || page.total < 0)) ||
    (page.nextCursor !== undefined &&
      (typeof page.nextCursor !== 'string' || !page.nextCursor)) ||
    (page.snapshot !== undefined &&
      (typeof page.snapshot !== 'string' || !page.snapshot))
  )
    throw new Error('Invalid remote page');
  return {
    ...page,
    ...(page.facets === undefined
      ? {}
      : { facets: validateFacets(page.facets) }),
  };
}
/** Separate cancellable traversal, never changes the displayed page. Requires a stable server ordering/snapshot. */
export type RemoteTraversal<T> = {
  signal: AbortSignal;
  cursor: boolean;
  getRowId: (row: T) => string;
  excludedIds?: readonly string[];
  requireSnapshot?: boolean;
  onProgress?: (loaded: number, total?: number) => void;
};
export async function* streamRemoteRows<
  T,
  Q extends { pagination: { pageIndex: number; pageSize: number } },
>(
  load: PageLoader<T, Q>,
  query: Q,
  options: RemoteTraversal<T>,
): AsyncGenerator<T> {
  const { signal, getRowId } = options,
    size = query.pagination.pageSize;
  if (!Number.isSafeInteger(size) || size < 1)
    throw new Error('Invalid page size');
  const excluded = new Set(options.excludedIds ?? []),
    seen = new Set<string>(),
    cursors = new Set<string>();
  let cursor: string | undefined,
    total: number | undefined,
    snapshot: string | undefined;
  for (let index = 0; ; index++) {
    signal.throwIfAborted();
    const page = validatePage(
      await load(
        { ...query, pagination: { pageIndex: index, pageSize: size } },
        { signal, cursor, snapshot },
      ),
    );
    signal.throwIfAborted();
    if (index === 0) {
      snapshot = page.snapshot;
      if (options.requireSnapshot && !snapshot)
        throw new Error('Server snapshot required for export');
    } else if (page.snapshot !== snapshot)
      throw new Error('Remote snapshot changed during export');
    if (page.total !== undefined) {
      if (total !== undefined && page.total !== total)
        throw new Error('Remote result changed during export');
      total = page.total;
    }
    for (const row of page.rows) {
      const id = getRowId(row);
      if (!id || seen.has(id))
        throw new Error(
          'Duplicate or missing remote row identity; use a stable export snapshot',
        );
      seen.add(id);
      if (!excluded.has(id)) {
        signal.throwIfAborted();
        yield row;
      }
    }
    if (total !== undefined && seen.size > total)
      throw new Error('Remote total does not match exported rows');
    options.onProgress?.(seen.size, total);
    if (options.cursor) {
      if (page.nextCursor === undefined) {
        if (total !== undefined && total !== seen.size)
          throw new Error('Incomplete remote export');
        return;
      }
      if (cursors.has(page.nextCursor) || !page.rows.length)
        throw new Error('Remote cursor did not advance');
      cursors.add(page.nextCursor);
      cursor = page.nextCursor;
    } else {
      if (total !== undefined && seen.size === total) return;
      if (page.rows.length < size) {
        if (total !== undefined && seen.size !== total)
          throw new Error('Incomplete remote export');
        return;
      }
      if (!page.rows.length)
        throw new Error('Remote pagination did not advance');
    }
  }
}
export async function collectRemoteRows<
  T,
  Q extends { pagination: { pageIndex: number; pageSize: number } },
>(load: PageLoader<T, Q>, query: Q, options: RemoteTraversal<T>): Promise<T[]> {
  const rows: T[] = [];
  for await (const row of streamRemoteRows(load, query, options))
    rows.push(row);
  return rows;
}
export type PageLoader<T, Q> = (
  query: Q,
  ctx: { signal: AbortSignal; cursor?: string; snapshot?: string },
) => Promise<RemotePage<T>>;
export type RemoteResult<T> =
  | { status: 'ready'; page: RemotePage<T> }
  | { status: 'error'; error: unknown }
  | { status: 'aborted' };
type Policy = {
  ttlMs: number;
  maxEntries: number;
  retries: number;
  shouldRetry?: (error: unknown) => boolean;
};
type Flight<T> = {
  controller: AbortController;
  promise: Promise<RemoteResult<T>>;
};
/** Foreground navigation and at most one speculative page share in-flight requests. */
export class RemoteSource<T, Q> {
  private foreground: string | undefined;
  private speculative: string | undefined;
  private flights = new Map<string, Flight<T>>();
  private cache = new Map<string, { time: number; page: RemotePage<T> }>();
  private load: PageLoader<T, Q>;
  private policy: Policy;
  constructor(load: PageLoader<T, Q>, policy: Policy) {
    if (
      !Number.isFinite(policy.ttlMs) ||
      policy.ttlMs < 0 ||
      !Number.isSafeInteger(policy.maxEntries) ||
      policy.maxEntries < 0 ||
      !Number.isSafeInteger(policy.retries) ||
      policy.retries < 0
    )
      throw new Error('Invalid remote cache policy');
    this.load = load;
    this.policy = policy;
  }
  private abort(key: string) {
    const flight = this.flights.get(key);
    if (flight) {
      this.flights.delete(key);
      flight.controller.abort();
    }
  }
  cancel() {
    for (const key of this.flights.keys()) this.abort(key);
    this.foreground = undefined;
    this.speculative = undefined;
  }
  invalidate() {
    this.cancel();
    this.cache.clear();
  }
  request(query: Q, cursor?: string): Promise<RemoteResult<T>> {
    const key = JSON.stringify([query, cursor]);
    for (const other of this.flights.keys())
      if (other !== key) this.abort(other);
    this.foreground = key;
    this.speculative = undefined;
    return this.acquire(key, query, cursor);
  }
  /** Never abort a foreground request to make room for speculative work. */
  prefetch(query: Q, cursor?: string): Promise<RemoteResult<T>> {
    if (!this.policy.ttlMs || !this.policy.maxEntries)
      return Promise.resolve({ status: 'aborted' });
    const key = JSON.stringify([query, cursor]);
    if (key === this.foreground) return this.acquire(key, query, cursor);
    if (this.speculative !== undefined && this.speculative !== key)
      this.abort(this.speculative);
    this.speculative = key;
    return this.acquire(key, query, cursor);
  }
  private acquire(
    key: string,
    query: Q,
    cursor?: string,
  ): Promise<RemoteResult<T>> {
    const cached = this.cache.get(key);
    if (
      cached &&
      this.policy.ttlMs > 0 &&
      Date.now() - cached.time < this.policy.ttlMs
    ) {
      this.cache.delete(key);
      this.cache.set(key, cached);
      return Promise.resolve({ status: 'ready', page: cached.page });
    }
    this.cache.delete(key);
    const current = this.flights.get(key);
    if (current) return current.promise;
    const controller = new AbortController();
    const promise = this.run(key, query, cursor, controller).finally(() => {
      if (this.flights.get(key)?.controller === controller)
        this.flights.delete(key);
    });
    this.flights.set(key, { controller, promise });
    return promise;
  }
  private async run(
    key: string,
    query: Q,
    cursor: string | undefined,
    controller: AbortController,
  ): Promise<RemoteResult<T>> {
    for (let attempt = 0; ; attempt++) {
      try {
        const page = validatePage(
          await this.load(query, { signal: controller.signal, cursor }),
        );
        if (controller.signal.aborted) return { status: 'aborted' };
        if (this.policy.ttlMs > 0 && this.policy.maxEntries > 0) {
          this.cache.set(key, { time: Date.now(), page });
          while (this.cache.size > this.policy.maxEntries)
            this.cache.delete(this.cache.keys().next().value!);
        }
        return { status: 'ready', page };
      } catch (error) {
        if (controller.signal.aborted) return { status: 'aborted' };
        if (attempt >= this.policy.retries || !this.policy.shouldRetry?.(error))
          return { status: 'error', error };
        await new Promise<void>((resolve) => {
          const timer = setTimeout(done, Math.min(4000, 200 * 2 ** attempt));
          function done() {
            clearTimeout(timer);
            controller.signal.removeEventListener('abort', done);
            resolve();
          }
          controller.signal.addEventListener('abort', done, { once: true });
          if (controller.signal.aborted) done();
        });
        if (controller.signal.aborted) return { status: 'aborted' };
      }
    }
  }
}
