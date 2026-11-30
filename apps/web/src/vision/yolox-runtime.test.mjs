import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  geometry,
  packBGR,
  decodeYolox,
  SIZE,
} from '../../public/yolox-runtime.mjs';
const shape = [1, 8400, 85];
const make = () => new Float32Array(8400 * 85);
function put(
  data,
  {
    stride = 8,
    gx = 10,
    gy = 10,
    cx = 84,
    cy = 84,
    w = 32,
    h = 40,
    cls = 18,
    score = 0.9,
    obj = 0.8,
  } = {},
) {
  const offset = { 8: 0, 16: 6400, 32: 8000 }[stride],
    p = (offset + gy * (640 / stride) + gx) * 85;
  data[p] = cx / stride - gx;
  data[p + 1] = cy / stride - gy;
  data[p + 2] = Math.log(w / stride);
  data[p + 3] = Math.log(h / stride);
  data[p + 4] = obj;
  data[p + 5 + cls] = score;
}
test('letterbox uses top-left content, BGR planes and raw pixel range', () => {
  assert.deepEqual(geometry(1280, 640), {
    ratio: 0.5,
    width: 640,
    height: 320,
  });
  assert.deepEqual(geometry(320, 640), { ratio: 1, width: 320, height: 640 });
  const rgba = new Uint8ClampedArray(SIZE * SIZE * 4);
  rgba.set([5, 17, 250, 255]);
  const data = packBGR(rgba);
  assert.equal(data[0], 250);
  assert.equal(data[SIZE * SIZE], 17);
  assert.equal(data[SIZE * SIZE * 2], 5);
  assert.throws(() => packBGR(new Uint8Array(4)));
  assert.throws(() => geometry(0, 640));
});
test('raw YOLOX outputs decode stride, exp dimensions, COCO sheep and objectness times class score', () => {
  const data = make();
  put(data);
  put(data, { stride: 16, gx: 5, gy: 5, cls: 18, obj: 0.5 });
  put(data, { stride: 32, gx: 6, gy: 5, cx: 192, cy: 160, cls: 16 });
  const rows = decodeYolox(data, shape, 1280, 640);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].categories[0].categoryName, 'sheep');
  assert.ok(Math.abs(rows[0].categories[0].score - 0.72) < 1e-6);
  const b = rows[0].boundingBox;
  assert.ok(
    Math.abs(b.originX - 136) < 1e-4 && Math.abs(b.originY - 128) < 1e-4,
  );
  assert.ok(Math.abs(b.width - 64) < 1e-4 && Math.abs(b.height - 80) < 1e-4);
  assert.equal(rows[1].categories[0].categoryName, 'dog');
});
test('rejects incompatible shapes, filters bad or padded predictions, preserves distinct nearby boxes', () => {
  const data = make();
  put(data);
  put(data, { gx: 15, cx: 120 });
  put(data, { gx: 16, cx: 130, cy: 450 });
  put(data, { gx: 17, cx: 140, obj: NaN });
  const rows = decodeYolox(data, shape, 640, 320);
  assert.equal(rows.length, 2);
  assert.throws(() => decodeYolox(data, [1, 85, 8400], 640, 320));
  assert.throws(() => decodeYolox(data, shape, 640, 320, -1));
});
test('target category uses its actual model score rather than relabeling the top class', () => {
  const data = make();
  put(data, { cls: 16, score: 0.9 });
  const p = (10 * 80 + 10) * 85;
  data[p + 5 + 18] = 0.65;
  const all = decodeYolox(data, shape, 640, 640);
  assert.equal(all[0].categories[0].categoryName, 'dog');
  const sheep = decodeYolox(data, shape, 640, 640, 0.05, 'sheep');
  assert.equal(sheep[0].categories[0].categoryName, 'sheep');
  assert.ok(Math.abs(sheep[0].categories[0].score - 0.52) < 1e-6);
  assert.equal(decodeYolox(data, shape, 640, 640, 0.05, 'cat').length, 0);
  assert.throws(() => decodeYolox(data, shape, 640, 640, 0.05, 'made-up'));
});
