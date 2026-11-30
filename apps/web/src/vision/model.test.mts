import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDetections,
  visibleDetections,
  countClasses,
  csv,
  fitDimensions,
  frameDelay,
} from './model.ts';
const sample = (name: string, score: number, x = 10) => ({
  categories: [{ categoryName: name, score }],
  boundingBox: { originX: x, originY: 10, width: 30, height: 40 },
});
test('clips valid boxes, rejects malformed results', () => {
  const rows = normalizeDetections(
    [
      sample('cat', 0.9, -10),
      sample('cat', NaN),
      sample('dog', 0.7, 101),
      sample('dog', 0.7, 90),
    ],
    100,
    100,
  );
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0]?.box, { x: 0, y: 10, width: 20, height: 40 });
  assert.equal(rows[1]?.box.width, 10);
  assert.throws(() => normalizeDetections([], 0, 100));
});
test('counts only visible objects in the current frame', () => {
  const rows = normalizeDetections(
    [sample('cat', 0.9), sample('cat', 0.2), sample('dog', 0.8)],
    100,
    100,
  );
  assert.deepEqual(countClasses(visibleDetections(rows, 0.5, '')), [
    { label: 'cat', count: 1 },
    { label: 'dog', count: 1 },
  ]);
  assert.equal(visibleDetections(rows, 0.5, 'dog').length, 1);
  assert.deepEqual(countClasses([]), []);
});
test('export confidence and pixel coordinates, preserve aspect', () => {
  assert.match(
    csv(normalizeDetections([sample('cat', 0.9)], 100, 100)),
    /1,"cat",0.9,10,10,30,40/,
  );
  assert.deepEqual(fitDimensions(4000, 2000, 1000), {
    width: 1000,
    height: 500,
  });
  assert.deepEqual(fitDimensions(40, 80, 1000), { width: 40, height: 80 });
});

test('frame pacing never queues slow frames or busy-spins', () => {
  assert.equal(frameDelay(5, 50), 150);
  assert.equal(frameDelay(5, 300), 16);
  assert.equal(frameDelay(10, 0), 100);
  assert.throws(() => frameDelay(0, 10));
  assert.throws(() => frameDelay(5, NaN));
});
