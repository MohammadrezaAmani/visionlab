import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SpatialAnalytics,
  defaultSpatial,
  sumSpatial,
  validateSpatial,
} from './spatial.ts';
import type { Detection } from './model.ts';
const config = { ...defaultSpatial, mode: 'both' as const };
const d = (id: string, x: number, y = 0.5, label = 'car'): Detection => ({
  id,
  label,
  score: 0.9,
  box: { x: x * 100 - 2, y: y * 100 - 2, width: 4, height: 4 },
});
test('directional crossings, observed region occupancy, entry, exit and dwell are separate', () => {
  const a = new SpatialAnalytics(config);
  a.update([d('1', 0.1)], 0, 100, 100);
  a.update([d('1', 0.3)], 1, 100, 100);
  a.update([d('1', 0.5)], 2, 100, 100);
  a.update([d('1', 0.7)], 3, 100, 100);
  a.update([d('1', 0.9)], 4, 100, 100);
  assert.deepEqual(sumSpatial(a.snapshot().rows), {
    forward: 1,
    backward: 0,
    entered: 1,
    exited: 1,
    occupancy: 0,
    observedSeconds: 2,
  });
  a.update([d('1', 0.7)], 5, 100, 100);
  a.update([d('1', 0.3)], 6, 100, 100);
  assert.equal(sumSpatial(a.snapshot().rows).backward, 1);
});
test('missing objects, seek, class changes and long gaps never fabricate events', () => {
  const a = new SpatialAnalytics(config);
  a.update([d('1', 0.1)], 0, 100, 100);
  a.update([], 1, 100, 100);
  a.update([d('1', 0.9)], 2, 100, 100);
  a.discontinuity();
  a.update([d('1', 0.1)], 5, 100, 100);
  a.update([d('1', 0.9)], 10, 100, 100);
  a.update([d('1', 0.1, 0.5, 'bus')], 11, 100, 100);
  const s = sumSpatial(a.snapshot().rows);
  assert.equal(s.forward + s.backward + s.entered + s.exited, 0);
  assert.equal(s.occupancy, 0);
});
test('normalization, duplicate IDs, deadband, and resetting geometry', () => {
  const a = new SpatialAnalytics(config);
  a.update([d('1', 0.3), d('1', 0.3)], 0, 100, 100);
  assert.equal(sumSpatial(a.snapshot().rows).occupancy, 1);
  a.update([d('1', 0.502)], 1, 100, 100);
  a.update([d('1', 0.499)], 1.1, 100, 100);
  assert.equal(sumSpatial(a.snapshot().rows).forward, 0);
  a.update([d('1', 0.7)], 1.2, 100, 100);
  assert.equal(sumSpatial(a.snapshot().rows).forward, 1);
  a.reset({ ...config, axis: 'y' });
  assert.equal(a.snapshot().frames, 0);
  assert.throws(() =>
    validateSpatial({
      ...config,
      region: { left: 0.8, right: 0.2, top: 0, bottom: 1 },
    }),
  );
});
