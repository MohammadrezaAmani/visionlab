import test from 'node:test';
import assert from 'node:assert/strict';
import { photoModels, photoModel } from './photo-models.mjs';
import {
  validateInventory,
  photoAvailable,
  photoRequiredPaths,
  assetMime,
  runtimePaths,
  type Inventory,
} from './offline-models.ts';
test('optional photo models use only pinned same-origin asset paths and separate groups; classification reuses MediaPipe runtime', () => {
  const inventory: Inventory = {};
  for (const m of photoModels)
    for (const [p, url] of m.assets)
      inventory[p] = { url, sha256: 'a'.repeat(64), bytes: 2048 };
  for (const p of [...runtimePaths.mediapipe, ...runtimePaths.yolox])
    inventory[p] = {
      url: 'https://test.invalid/' + p,
      sha256: 'a'.repeat(64),
      bytes: 2048,
    };
  const valid = validateInventory(inventory);
  assert.ok(photoModels.every((m) => photoAvailable(m, valid)));
  assert.ok(
    photoRequiredPaths(photoModel('classification')).includes(
      'vision_bundle.mjs',
    ),
  );
  assert.ok(
    !photoRequiredPaths(photoModel('faces')).includes('vision_bundle.mjs'),
  );
  delete valid['photos/face/model/face_recognition_model.bin'];
  assert.equal(photoAvailable(photoModel('faces'), valid), false);
  assert.equal(photoAvailable(photoModel('classification'), valid), true);
  assert.equal(
    assetMime('photos/face/model/test-weights_manifest.json'),
    'application/json',
  );
});

test('default web and desktop tag pack ships only TinyCLIP; heavyweight models and OCR require explicit flags', async () => {
  const { selectPhotoModels, removablePhotoPaths, tinyModelId } =
    await import('./photo-models.mjs');
  assert.deepEqual(
    selectPhotoModels(['--photo-tags']).map((m) => m.id),
    ['tiny'],
  );
  assert.deepEqual(
    selectPhotoModels(['--photo-ocr']).map((m) => m.id),
    ['ocr'],
  );
  assert.ok(
    selectPhotoModels(['--photo-intelligence']).some(
      (m) => m.id === 'semantic',
    ),
  );
  const tiny = photoModel('tiny');
  assert.equal(tiny.assets.filter(([p]) => p.endsWith('.onnx')).length, 1);
  assert.ok(
    tiny.assets.some(
      ([p, url]) =>
        p.includes(tinyModelId) &&
        url.includes('9463a9c508a344c837ffefe9d724f3827bf2dc79'),
    ),
  );
  assert.ok(
    removablePhotoPaths(tiny).every(
      (p) => !p.startsWith('photos/transformers/'),
    ),
  );
});

// Inspect the actual installer plan without fetching network resources.
test('photo-only installer never downloads legacy classifier or unrelated detector assets', async () => {
  const { assetPlan } = await import('../../scripts/vision-asset-plan.mjs');
  const plan = (...args: string[]) => assetPlan(args) as [string, string][];
  const tags = plan('--photo-tags');
  assert.deepEqual(tags, photoModel('tiny').assets);
  assert.ok(
    tags.every(
      ([p, url]) =>
        p.startsWith('photos/') && !url.includes('storage.googleapis.com'),
    ),
  );
  const defaults = plan();
  assert.ok(defaults.some(([p]) => p.startsWith('efficientdet-')));
  assert.ok(defaults.every(([p]) => !p.startsWith('photos/')));
  const combined = plan('--model=lite0', '--photo-tags');
  assert.ok(combined.some(([p]) => p.startsWith('efficientdet-')));
  assert.ok(tags.every(([p]) => combined.some(([q]) => p === q)));
  const legacy = plan('--photos');
  assert.ok(legacy.some(([p]) => p === 'photos/efficientnet-lite0.tflite'));
  assert.ok(legacy.some(([p]) => p === 'vision_bundle.mjs'));
});
