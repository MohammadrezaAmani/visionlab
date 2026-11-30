import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createHttpPageLoader, parseRemoteRecord } from './http-page-source.ts';
import { streamRemoteRows } from './remote-source.ts';
import {
  createMutationClient,
  makeUpdate,
  makeDelete,
  MutationFailure,
} from './remote-mutations.ts';
const policy = {
  versionField: 'version',
  editableFields: ['title', 'count', 'settings'],
  allowDelete: true,
};
const row = {
  id: 'a',
  version: 'r1',
  title: 'before',
  count: 2,
  settings: { enabled: true },
};

test('HTTP loader traverses real HTTP transport with query, cursor and snapshot', async () => {
  const received: unknown[] = [];
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const part of req) body += String(part);
    const request = JSON.parse(body);
    received.push({ method: req.method, body: request });
    res.setHeader('content-type', 'application/json');
    res.end(
      JSON.stringify(
        request.cursor
          ? {
              rows: [{ id: 'b', title: 'second' }],
              total: 2,
              snapshot: 'stable',
            }
          : {
              rows: [{ id: 'a', title: 'first' }],
              total: 2,
              nextCursor: 'page-2',
              snapshot: 'stable',
            },
      ),
    );
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const load = createHttpPageLoader(
      `http://127.0.0.1:${address.port}/query`,
      { parseRow: parseRemoteRecord, getRowId: (r) => r.id, cursor: true },
    );
    const query = { search: 'term', pagination: { pageIndex: 0, pageSize: 1 } },
      rows = [];
    for await (const row of streamRemoteRows(load, query, {
      signal: new AbortController().signal,
      cursor: true,
      getRowId: (r) => r.id,
      requireSnapshot: true,
    }))
      rows.push(row.id);
    assert.deepEqual(rows, ['a', 'b']);
    assert.deepEqual(received, [
      { method: 'POST', body: { query } },
      {
        method: 'POST',
        body: {
          query: { ...query, pagination: { pageIndex: 1, pageSize: 1 } },
          cursor: 'page-2',
          snapshot: 'stable',
        },
      },
    ]);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

test('real HTTP test fixture commits a versioned update, rejects a stale delete, then deletes current revision', async () => {
  let current: typeof row | undefined = { ...row };
  const received: unknown[] = [];
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const part of req) body += String(part);
    const mutation = JSON.parse(body);
    received.push(mutation);
    res.setHeader('content-type', 'application/json');
    if (
      !current ||
      mutation.id !== current.id ||
      mutation.version !== current.version
    ) {
      res.statusCode = 409;
      res.end('{}');
      return;
    }
    if (mutation.operation === 'delete') {
      current = undefined;
      res.end(
        JSON.stringify({
          operation: 'delete',
          requestId: mutation.requestId,
          id: mutation.id,
          deleted: true,
        }),
      );
      return;
    }
    current = { ...current, ...mutation.changes, version: 'r2' };
    res.end(
      JSON.stringify({
        operation: 'update',
        requestId: mutation.requestId,
        row: current,
      }),
    );
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const run = createMutationClient(
      `http://127.0.0.1:${addr.port}/mutate`,
      policy,
    );
    const signal = new AbortController().signal;
    const update = makeUpdate(row, { count: '4' }, policy, '1');
    const result = await run(update, signal);
    assert.deepEqual(result, {
      operation: 'update',
      row: { ...row, count: 4, version: 'r2' },
    });
    await assert.rejects(
      run(makeDelete(row, policy, '2'), signal),
      (e: unknown) => e instanceof MutationFailure && e.outcome === 'conflict',
    );
    assert.equal(current?.count, 4);
    assert.ok(result.operation === 'update');
    assert.deepEqual(await run(makeDelete(result.row, policy, '3'), signal), {
      operation: 'delete',
      id: 'a',
    });
    assert.equal(current, undefined);
    assert.equal(received.length, 3);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((e) => (e ? reject(e) : resolve())),
    );
  }
});
