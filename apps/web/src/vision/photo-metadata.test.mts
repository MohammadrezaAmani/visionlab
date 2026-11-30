import assert from 'node:assert/strict';
import test from 'node:test';
import {
  readExifJPEG,
  differenceHash,
  visualDistance,
} from './photo-metadata.ts';
// Construct a minimal valid JPEG APP1 TIFF segment. Test fixtures only.
function exif(little: boolean) {
  const a = new Uint8Array(180),
    d = new DataView(a.buffer);
  d.setUint16(0, little ? 0x4949 : 0x4d4d);
  const u16 = (i: number, v: number) => d.setUint16(i, v, little),
    u32 = (i: number, v: number) => d.setUint32(i, v, little);
  u16(2, 42);
  u32(4, 8);
  u16(8, 4);
  const tag = (
    at: number,
    id: number,
    type: number,
    len: number,
    value: number,
  ) => {
    u16(at, id);
    u16(at + 2, type);
    u32(at + 4, len);
    if (type === 3) u16(at + 8, value);
    else u32(at + 8, value);
  };
  tag(10, 0x10f, 2, 7, 90);
  tag(22, 0x110, 2, 7, 100);
  tag(34, 0x112, 3, 1, 6);
  tag(46, 0x8769, 4, 1, 64);
  u16(64, 1);
  tag(66, 0x9003, 2, 20, 110);
  a.set(new TextEncoder().encode('Camera\0'), 90);
  a.set(new TextEncoder().encode('Model1\0'), 100);
  a.set(new TextEncoder().encode('2025:07:01 14:30:00\0'), 110);
  const jpg = new Uint8Array(2 + 4 + 6 + a.length + 2);
  jpg.set([255, 216, 255, 225, 0, 0, 69, 120, 105, 102, 0, 0]);
  new DataView(jpg.buffer).setUint16(4, 2 + 6 + a.length);
  jpg.set(a, 12);
  jpg.set([255, 217], jpg.length - 2);
  return jpg;
}
test('Exif date is local camera time, camera model and orientation are parsed in both byte orders', () => {
  for (const order of [true, false])
    assert.deepEqual(readExifJPEG(exif(order)), {
      make: 'Camera',
      camera: 'Model1',
      orientation: 6,
      capturedAt: '2025-07-01T14:30:00',
    });
});
test('invalid and truncated image metadata never throws', () => {
  const a = exif(true);
  for (let n = 0; n < a.length; n++)
    assert.doesNotThrow(() => readExifJPEG(a.subarray(0, n)));
  assert.deepEqual(readExifJPEG(new Uint8Array([1, 2, 3])), {});
});
test('difference hash is deterministic, distinguishes opposite gradients', () => {
  const left = Uint8Array.from({ length: 288 }, (_, i) =>
      i % 4 === 3 ? 255 : (Math.floor(i / 4) % 9) * 20,
    ),
    right = Uint8Array.from(left, (v, i) => (i % 4 === 3 ? 255 : 255 - v));
  assert.equal(differenceHash(left), '0000000000000000');
  assert.equal(visualDistance(differenceHash(left), differenceHash(right)), 64);
  assert.equal(visualDistance('invalid', '0000000000000000'), Infinity);
});
