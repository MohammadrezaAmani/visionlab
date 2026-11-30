import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IdleSessionCache } from './session-cache.ts';
function item() {
  return {
    closed: 0,
    close() {
      this.closed++;
    },
  };
}
test('idle graph transfer is exclusive; same model/backend is reusable, others are not', () => {
  const pool = new IdleSessionCache<ReturnType<typeof item>>(),
    a = item();
  pool.put('GPU:s', a);
  assert.equal(pool.take('CPU:s'), undefined);
  assert.equal(pool.take('GPU:s'), a);
  assert.equal(pool.take('GPU:s'), undefined);
  pool.clear();
  assert.equal(a.closed, 0);
});
test('idle capacity, replacement and explicit eviction release resources exactly once', () => {
  const pool = new IdleSessionCache<ReturnType<typeof item>>(),
    a = item(),
    b = item(),
    c = item();
  pool.put('auto:s', a);
  pool.put('auto:s', a);
  assert.equal(a.closed, 0);
  pool.put('auto:s', b);
  assert.equal(a.closed, 1);
  pool.put('GPU:m', c);
  assert.equal(b.closed, 1);
  pool.evict('GPU:m');
  pool.clear();
  assert.equal(c.closed, 1);
});
test('idle session expires; disabled cache closes immediately', async () => {
  const a = item(),
    b = item(),
    pool = new IdleSessionCache<ReturnType<typeof item>>(5, 1);
  pool.put('a', a);
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(a.closed, 1);
  assert.equal(pool.take('a'), undefined);
  new IdleSessionCache<ReturnType<typeof item>>(0).put('b', b);
  assert.equal(b.closed, 1);
});
