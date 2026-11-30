import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RemoteSource,
  collectRemoteRows,
  streamRemoteRows,
  type PageLoader,
  type RemotePage,
} from './remote-source';
import type { TableQuery, RemoteTable } from './DataTable';
/** Supply a stable, authenticated, response-validating loader. Changing query/cursor hides stale results immediately. */
export function useRemoteTable<T>(
  load: PageLoader<T, TableQuery>,
  options?: {
    cursor?: boolean;
    supportsAdvancedFilters?: boolean;
    ttlMs?: number;
    maxEntries?: number;
    retries?: number;
    shouldRetry?: (error: unknown) => boolean;
    pageSize?: number;
    prefetchNextPage?: boolean;
    requireExportSnapshot?: boolean;
    /** Enable all-results traversal only for stable snapshot queries. */ exportGetRowId?: (
      row: T,
    ) => string;
  },
) {
  const [query, setQuery] = useState<TableQuery>({
    search: '',
    sorting: [],
    filters: [],
    pagination: { pageIndex: 0, pageSize: options?.pageSize ?? 25 },
  });
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const [revision, setRevision] = useState(0);
  const source = useMemo(
    () =>
      new RemoteSource(load, {
        ttlMs: options?.ttlMs ?? 0,
        maxEntries: options?.maxEntries ?? 0,
        retries: options?.retries ?? 0,
        shouldRetry: options?.shouldRetry,
      }),
    [
      load,
      options?.ttlMs,
      options?.maxEntries,
      options?.retries,
      options?.shouldRetry,
    ],
  );
  const cursor = options?.cursor
    ? cursors[query.pagination.pageIndex]
    : undefined;
  const key = JSON.stringify([query, cursor, revision]);
  const [state, setState] = useState<{
    source: typeof source;
    key: string;
    page?: RemotePage<T>;
    error?: string;
  }>();
  useEffect(() => {
    let current = true;
    void source.request(query, cursor).then((result) => {
      if (!current || result.status === 'aborted') return;
      setState(
        result.status === 'ready'
          ? { source, key, page: result.page }
          : { source, key, error: String(result.error) },
      );
    });
    return () => {
      current = false;
    };
  }, [source, key, query, cursor]);
  useEffect(() => () => source.cancel(), [source]);
  const active =
    state?.source === source && state.key === key ? state : undefined;
  const loading = !active,
    page = active?.page;
  const cursorLoop = !!(
    options?.cursor &&
    page?.nextCursor &&
    cursors.slice(0, query.pagination.pageIndex + 1).includes(page.nextCursor)
  );
  useEffect(() => {
    if (!options?.prefetchNextPage || !page || cursorLoop) return;
    const { pageIndex, pageSize } = query.pagination;
    const hasNext = options.cursor
      ? !!page.nextCursor
      : page.total !== undefined
        ? (pageIndex + 1) * pageSize < page.total
        : page.rows.length === pageSize;
    if (hasNext)
      void source.prefetch(
        { ...query, pagination: { pageIndex: pageIndex + 1, pageSize } },
        options.cursor ? page.nextCursor : undefined,
      );
  }, [
    source,
    page,
    query,
    options?.prefetchNextPage,
    options?.cursor,
    cursorLoop,
  ]);
  function change(next: TableQuery) {
    if (options?.cursor) {
      const { pagination: a, ...old } = query,
        { pagination: b, ...now } = next;
      if (
        a.pageSize !== b.pageSize ||
        JSON.stringify(old) !== JSON.stringify(now)
      ) {
        setCursors([undefined]);
        next = { ...next, pagination: { ...b, pageIndex: 0 } };
      } else if (b.pageIndex >= cursors.length) return;
    }
    setQuery(next);
  }
  const refresh = useCallback(() => {
    source.invalidate();
    if (options?.cursor) {
      setCursors([undefined]);
      setQuery((old) => ({
        ...old,
        pagination: { ...old.pagination, pageIndex: 0 },
      }));
    }
    setRevision((n) => n + 1);
  }, [source, options?.cursor]);
  const remote: RemoteTable<T> = {
    facets: page?.facets,
    query,
    onQueryChange: change,
    rowCount: page?.total,
    loading,
    error: cursorLoop ? 'Remote cursor did not advance' : active?.error,
    retry: refresh,
    supportsAdvancedFilters: options?.supportsAdvancedFilters,
  };
  if (options?.exportGetRowId) {
    const getRowId = options.exportGetRowId;
    remote.exportRows = (query, ctx) =>
      collectRemoteRows(load, query, {
        ...ctx,
        cursor: !!options.cursor,
        requireSnapshot: options.requireExportSnapshot,
        getRowId,
      });
    remote.streamRows = (query, ctx) =>
      streamRemoteRows(load, query, {
        ...ctx,
        cursor: !!options.cursor,
        requireSnapshot: options.requireExportSnapshot,
        getRowId,
      });
  }
  if (options?.cursor)
    remote.cursor = {
      hasNext: !!page?.nextCursor && !cursorLoop,
      hasPrevious: !loading && query.pagination.pageIndex > 0,
      next: () => {
        if (!page?.nextCursor || cursorLoop) return;
        setCursors((old) => [
          ...old.slice(0, query.pagination.pageIndex + 1),
          page.nextCursor!,
        ]);
        setQuery((old) => ({
          ...old,
          pagination: {
            ...old.pagination,
            pageIndex: old.pagination.pageIndex + 1,
          },
        }));
      },
      previous: () => {
        if (!loading && query.pagination.pageIndex > 0)
          setQuery((old) => ({
            ...old,
            pagination: {
              ...old.pagination,
              pageIndex: old.pagination.pageIndex - 1,
            },
          }));
      },
    };
  return { data: page?.rows ?? [], remote, refresh };
}
