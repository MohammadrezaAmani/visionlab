export type TreePage<T> = { rows: T[]; nextCursor: string | null };
type Cache<T> = { rows: T[]; cursor: string | null; seen: Set<string> };
type Pending<T> = { controller: AbortController; promise: Promise<T[]> };
/** Identity and cursor ownership are validated before any page changes the cache.
 * Existing array-returning loaders remain a complete, single-page source. */
export class LazyTree<T> {
  private pending = new Map<string, Pending<T>>();
  private children = new Map<string, Cache<T>>();
  private roots = new Set<string>();
  private parents = new Map<string, string>();
  constructor(
    privateGetId: (row: T) => string,
    privateLoad: (
      row: T,
      signal: AbortSignal,
      cursor: string | null,
    ) => Promise<T[] | TreePage<T>>,
    roots: readonly T[],
  ) {
    this.getId = privateGetId;
    this.load = privateLoad;
    for (const row of roots) {
      const id = this.getId(row);
      if (!id || this.roots.has(id)) throw new Error('Duplicate root identity');
      this.roots.add(id);
    }
  }
  private getId: (row: T) => string;
  private load: (
    row: T,
    signal: AbortSignal,
    cursor: string | null,
  ) => Promise<T[] | TreePage<T>>;
  get(id: string) {
    return this.children.get(id)?.rows;
  }
  isLoading(id: string) {
    return this.pending.has(id);
  }
  hasMore(id: string) {
    const page = this.children.get(id);
    return !!page && page.cursor !== null;
  }
  dispose() {
    for (const request of this.pending.values()) request.controller.abort();
    this.pending.clear();
  }
  /** Preserve the node itself; drop all descendants and cancel in-flight reads. */
  invalidate(id: string) {
    const stack = [id],
      removed: string[] = [];
    while (stack.length) {
      const current = stack.pop()!;
      removed.push(current);
      const page = this.children.get(current);
      for (const row of page?.rows ?? []) {
        const child = this.getId(row);
        stack.push(child);
        this.parents.delete(child);
      }
      this.pending.get(current)?.controller.abort();
      this.pending.delete(current);
      this.children.delete(current);
    }
    return removed;
  }
  expand(row: T): Promise<T[] | undefined> {
    const id = this.getId(row);
    const cached = this.children.get(id);
    if (cached) return Promise.resolve(cached.rows);
    return this.fetch(row, null);
  }
  loadMore(row: T): Promise<T[] | undefined> {
    const id = this.getId(row),
      cached = this.children.get(id);
    if (!cached) return this.expand(row);
    return cached.cursor === null
      ? Promise.resolve(cached.rows)
      : this.fetch(row, cached.cursor);
  }
  private fetch(row: T, cursor: string | null): Promise<T[]> {
    const id = this.getId(row);
    if (!this.roots.has(id) && !this.parents.has(id))
      return Promise.reject(new Error('Unknown tree node'));
    const existing = this.pending.get(id);
    if (existing) return existing.promise;
    const controller = new AbortController();
    const promise = Promise.resolve()
      .then(async () => {
        controller.signal.throwIfAborted();
        const result = await this.load(row, controller.signal, cursor);
        controller.signal.throwIfAborted();
        const page = Array.isArray(result)
          ? { rows: result, nextCursor: null }
          : result;
        if (
          !page ||
          !Array.isArray(page.rows) ||
          (page.nextCursor !== null &&
            (typeof page.nextCursor !== 'string' || !page.nextCursor))
        )
          throw new Error('Invalid child page');
        const previous = this.children.get(id),
          seen = new Set(previous?.seen);
        if (cursor !== null) seen.add(cursor);
        if (page.nextCursor !== null && seen.has(page.nextCursor))
          throw new Error('Repeated child cursor');
        const identities = new Set<string>();
        for (const child of page.rows) {
          const key = this.getId(child);
          if (
            !key ||
            key === id ||
            identities.has(key) ||
            this.roots.has(key) ||
            this.parents.has(key)
          )
            throw new Error('Duplicate or cyclic child identity');
          identities.add(key);
        }
        const rows = [...(previous?.rows ?? []), ...page.rows];
        for (const key of identities) this.parents.set(key, id);
        this.children.set(id, { rows, cursor: page.nextCursor, seen });
        return rows;
      })
      .finally(() => {
        if (this.pending.get(id)?.controller === controller)
          this.pending.delete(id);
      });
    this.pending.set(id, { controller, promise });
    return promise;
  }
}
