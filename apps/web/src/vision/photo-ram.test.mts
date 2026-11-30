import test from 'node:test';
import assert from 'node:assert/strict';
import { ramTags, packRamRGB } from './photo-ram.ts';
test('RAM++ logits use each published tag threshold, skip disabled tags and reject wrong output size', () => {
  const logits = new Float32Array(4585).fill(-100),
    labels = Array.from(logits, (_, i) => 'tag' + i),
    thresholds = Array.from(logits, () => 0.8);
  logits[0] = 2;
  logits[1] = 2;
  thresholds[1] = 0.95;
  logits[2] = 100;
  thresholds[2] = 1;
  assert.deepEqual(
    ramTags(logits, labels, thresholds).map((t) => t.label),
    ['tag0'],
  );
  assert.throws(() => ramTags(logits.subarray(0, 2), labels, thresholds));
});
test('RAM++ RGB input is normalized in CHW order', () => {
  const n = 384 * 384,
    rgba = new Uint8ClampedArray(n * 4),
    out = new Float32Array(n * 3);
  rgba[0] = 255;
  rgba[1] = 128;
  packRamRGB(rgba, out);
  assert.ok(Math.abs(out[0]! - (1 - 0.485) / 0.229) < 1e-5);
  assert.ok(Math.abs(out[n]! - (128 / 255 - 0.456) / 0.224) < 1e-5);
  assert.ok(Math.abs(out[2 * n]! - (0 - 0.406) / 0.225) < 1e-5);
});
