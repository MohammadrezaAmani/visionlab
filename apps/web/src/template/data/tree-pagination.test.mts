import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LazyTree, type TreePage } from './tree-source.ts';
test('child pages are cursor-driven, concurrent reads deduplicate and failed pages remain atomic', async () => {
  let calls = 0,
    duplicate = true;
  const tree = new LazyTree<string>(
    (v) => v,
    async (row, _signal, cursor) => {
      calls++;
      if (row === 'r' && cursor === null)
        return { rows: ['a'], nextCursor: 'next' };
      if (duplicate) return { rows: ['a', 'b'], nextCursor: null };
      return { rows: ['b'], nextCursor: null };
    },
    ['r'],
  );
  await Promise.all([tree.expand('r'), tree.expand('r')]);
  assert.equal(calls, 1);
  assert.deepEqual(tree.get('r'), ['a']);
  assert.equal(tree.hasMore('r'), true);
  await assert.rejects(tree.loadMore('r'));
  assert.deepEqual(tree.get('r'), ['a']);
  assert.equal(tree.hasMore('r'), true);
  duplicate = false;
  await tree.loadMore('r');
  assert.deepEqual(tree.get('r'), ['a', 'b']);
  assert.equal(tree.hasMore('r'), false);
  await tree.loadMore('r');
  assert.equal(calls, 3);
});
test('invalidation aborts stale descendant requests, removes descendant identities, and permits a fresh read', async () => {
  let finish: ((v: TreePage<string>) => void) | undefined;
  let first = true;
  const tree = new LazyTree<string>(
    (v) => v,
    async (row) => {
      if (row === 'root') return { rows: ['a'], nextCursor: null };
      if (first) {
        first = false;
        return new Promise<TreePage<string>>((resolve) => {
          finish = resolve;
        });
      }
      return { rows: ['b'], nextCursor: null };
    },
    ['root'],
  );
  await tree.expand('root');
  const pending = tree.expand('a');
  await Promise.resolve();
  tree.invalidate('root');
  finish!({ rows: ['old'], nextCursor: null });
  await assert.rejects(pending);
  assert.equal(tree.get('a'), undefined);
  assert.equal(tree.get('root'), undefined);
  await tree.expand('root');
  await tree.expand('a');
  assert.deepEqual(tree.get('a'), ['b']);
  tree.invalidate('a');
  assert.deepEqual(tree.get('root'), ['a']);
  await tree.expand('a');
  assert.deepEqual(tree.get('a'), ['b']);
});
test('child cursors cannot repeat and a node cannot claim an identity owned by another branch', async () => {
  const tree = new LazyTree<string>(
    (v) => v,
    async (row, _signal, cursor) =>
      row === 'r1'
        ? { rows: cursor ? ['b'] : ['a'], nextCursor: 'repeat' }
        : { rows: ['a'], nextCursor: null },
    ['r1', 'r2'],
  );
  await tree.expand('r1');
  await assert.rejects(tree.loadMore('r1'), /cursor/i);
  assert.deepEqual(tree.get('r1'), ['a']);
  await assert.rejects(tree.expand('r2'), /identity/i);
  assert.equal(tree.get('r2'), undefined);
});
