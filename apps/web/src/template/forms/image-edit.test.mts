import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  imageRenderPlan,
  rotatedSize,
  fitImage,
  editedImageName,
  type QuarterTurn,
} from './image-edit-model.ts';

test('quarter turns map source pixel centers into the selected output without a full rotated buffer', () => {
  const source = { width: 4, height: 3 };
  const expected = [
    [0.5, 0.5],
    [2.5, 0.5],
    [3.5, 2.5],
    [0.5, 3.5],
  ];
  for (const [i, turn] of ([0, 90, 180, 270] as QuarterTurn[]).entries()) {
    const size = rotatedSize(source, turn);
    const {
      matrix: [a, b, c, d, e, f],
    } = imageRenderPlan(
      source,
      turn,
      { x: 0, y: 0, ...size },
      size,
      'image/png',
      1,
    );
    assert.deepEqual(
      [a * 0.5 + c * 0.5 + e, b * 0.5 + d * 0.5 + f],
      expected[i],
    );
  }
  const { matrix } = imageRenderPlan(
    source,
    90,
    { x: 1, y: 1, width: 2, height: 3 },
    { width: 4, height: 6 },
    'image/jpeg',
    0.8,
  );
  assert.deepEqual(matrix, [0, 2, -2, 0, 4, -2]);
});
test('crop, output budget, quality, encoding and aspect validation', () => {
  const source = { width: 100, height: 50 },
    crop = { x: 10, y: 10, width: 80, height: 40 };
  assert.deepEqual(fitImage(crop, 'width', 120), { width: 120, height: 60 });
  assert.deepEqual(fitImage(crop, 'height', 15), { height: 15, width: 30 });
  assert.throws(() =>
    imageRenderPlan(source, 0, { ...crop, x: 21 }, crop, 'image/png', 1),
  );
  assert.throws(() =>
    imageRenderPlan(
      source,
      0,
      crop,
      { width: 100, height: 100 },
      'image/png',
      1,
      9999,
    ),
  );
  assert.throws(() =>
    imageRenderPlan(source, 0, crop, { width: 0, height: 1 }, 'image/png', 1),
  );
  assert.throws(() => imageRenderPlan(source, 0, crop, crop, 'image/png', NaN));
  assert.throws(() => fitImage(crop, 'width', 1.5));
  assert.equal(
    editedImageName('archive.photo.PNG', 'image/jpeg'),
    'archive.photo-edited.jpg',
  );
});
