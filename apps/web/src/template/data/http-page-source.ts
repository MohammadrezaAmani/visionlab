import {
  validatePage,
  type PageLoader,
  type RemotePage,
} from './remote-source.ts';

export type RemoteRecord = Record<string, unknown> & { id: string };
export class RemoteHttpError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`Remote request failed (HTTP ${status})`);
    this.status = status;
    this.name = 'RemoteHttpError';
  }
}
export function retryRemoteHttp(error: unknown) {
  return (
    (error instanceof RemoteHttpError &&
      (error.status === 408 || error.status === 429 || error.status >= 500)) ||
    error instanceof TypeError
  );
}
export function remoteEndpoint(value: string): string {
  const url = new URL(value.trim());
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.hash
  )
    throw new Error(
      'Use an absolute HTTP(S) endpoint without credentials or fragment',
    );
  return url.href;
}
export function remoteFieldIds(value: string): string[] {
  const fields = value
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  if (
    !fields.length ||
    new Set(fields).size !== fields.length ||
    fields.some(
      (x) =>
        x.startsWith('__') ||
        x === 'constructor' ||
        x === 'prototype' ||
        /[\u0000-\u001f]/.test(x),
    )
  )
    throw new Error('Enter unique, valid column keys');
  return fields;
}
export function parseRemoteRecord(value: unknown): RemoteRecord {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    !Object.hasOwn(value, 'id') ||
    typeof (value as RemoteRecord).id !== 'string' ||
    !(value as RemoteRecord).id.trim()
  )
    throw new Error('Every remote record must have a nonempty string id');
  return value as RemoteRecord;
}
export function remoteCellText(row: RemoteRecord, key: string): string {
  const value = Object.hasOwn(row, key) ? row[key] : undefined;
  return value == null
    ? ''
    : typeof value === 'object'
      ? JSON.stringify(value)
      : String(value);
}
/** Read-only query protocol. Authentication, if needed, is supplied by the host application,
 * never inferred from a URL or persisted by the lab. */
export function createHttpPageLoader<
  T,
  Q extends { pagination: { pageIndex: number; pageSize: number } },
>(
  endpoint: string,
  options: {
    parseRow: (value: unknown) => T;
    getRowId: (row: T) => string;
    cursor?: boolean;
    headers?: HeadersInit;
    credentials?: RequestCredentials;
    fetcher?: typeof fetch;
  },
): PageLoader<T, Q> {
  const url = remoteEndpoint(endpoint),
    fetcher = options.fetcher ?? fetch;
  return async (query, { signal, cursor, snapshot }) => {
    const { pageIndex, pageSize } = query.pagination;
    if (
      !Number.isSafeInteger(pageIndex) ||
      pageIndex < 0 ||
      !Number.isSafeInteger(pageSize) ||
      pageSize < 1
    )
      throw new Error('Invalid pagination');
    if (!options.cursor && cursor !== undefined)
      throw new Error('Cursor is not enabled');
    const headers = new Headers(options.headers);
    headers.set('content-type', 'application/json');
    headers.set('accept', 'application/json');
    signal.throwIfAborted();
    const response = await fetcher(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ query, cursor, snapshot }),
      signal,
      credentials: options.credentials ?? 'omit',
      redirect: 'error',
      cache: 'no-store',
    });
    if (!response.ok) throw new RemoteHttpError(response.status);
    const raw: unknown = await response.json();
    signal.throwIfAborted();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
      throw new Error('Invalid remote response');
    const page = validatePage(raw as RemotePage<unknown>);
    if (
      page.rows.length > pageSize ||
      (!options.cursor && page.total === undefined) ||
      (!options.cursor && page.nextCursor !== undefined)
    )
      throw new Error('Invalid remote pagination response');
    if (page.total !== undefined && page.total < page.rows.length)
      throw new Error('Invalid remote total');
    if (
      !options.cursor &&
      page.total !== undefined &&
      page.rows.length !==
        Math.max(0, Math.min(pageSize, page.total - pageIndex * pageSize))
    )
      throw new Error('Incomplete offset page');
    if (
      options.cursor &&
      page.nextCursor !== undefined &&
      (page.nextCursor === cursor || !page.rows.length)
    )
      throw new Error('Cursor did not advance');
    if (snapshot !== undefined && page.snapshot !== snapshot)
      throw new Error('Remote snapshot changed');
    const seen = new Set<string>();
    const rows = page.rows.map((rawRow) => {
      const row = options.parseRow(rawRow),
        id = options.getRowId(row);
      if (!id || seen.has(id))
        throw new Error('Duplicate or missing remote row identity');
      seen.add(id);
      return row;
    });
    return { ...page, rows };
  };
}
