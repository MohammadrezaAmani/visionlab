import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  models,
  detectorSpec,
  modelAssets,
  selectModelAssets,
  supportsTarget,
  modelOptionLabel,
  installedModelIds,
} from './model-registry.mjs';
import {
  geometry,
  packBGR,
  decodeYolox,
  modelDigest,
  verifiedBytes,
} from '../../public/yolox-runtime.mjs';
import { readFileSync } from 'node:fs';

test('catalog identifies ten model IDs and distinct official versioned sources', () => {
  assert.equal(models.length, 10);
  assert.equal(new Set(models.map((m) => m.id)).size, 10);
  assert.equal(detectorSpec('ssd-mobilenet-v2').inputEdge, 256);
  assert.equal(detectorSpec('yolox-nano').inputEdge, 416);
  assert.equal(detectorSpec('yolox-tiny').inputEdge, 416);
  assert.equal(detectorSpec('yolox-x').inputEdge, 640);
  const weights = models.flatMap(modelAssets);
  assert.equal(new Set(weights.map(([name]) => name)).size, weights.length);
  assert.ok(
    weights.every(
      ([name, url]) =>
        /^https:\/\/(github\.com|storage\.googleapis\.com)\//.test(url) &&
        !name.includes('..'),
    ),
  );
  assert.equal(
    modelOptionLabel(detectorSpec('yolox-nano')),
    'YOLOX-Nano (416)',
  );
  assert.throws(() => detectorSpec('unknown'));
});
test('standard deployment excludes heavyweight models; explicit selections and old installer remain supported', () => {
  assert.deepEqual(
    selectModelAssets([]).map((m) => m.id),
    ['lite0', 'lite2'],
  );
  assert.deepEqual(
    selectModelAssets(['--yolox']).map((m) => m.id),
    ['yolox-s'],
  );
  assert.equal(selectModelAssets(['--standard']).length, 8);
  assert.equal(selectModelAssets(['--all']).length, 10);
  assert.deepEqual(
    selectModelAssets([
      '--model=yolox-x',
      '--model=yolox-nano',
      '--model=yolox-x',
    ]).map((m) => m.id),
    ['yolox-x', 'yolox-nano'],
  );
  assert.throws(() => selectModelAssets(['--model=../x']));
  assert.throws(() => selectModelAssets(['--standard', '--all']));
  assert.equal(supportsTarget('auto'), true);
  for (const m of models)
    assert.equal(supportsTarget(m.id), m.family === 'yolox');
});
test('Nano and Tiny use native 416 input, 3549 predictions, BGR and actual target scores', () => {
  const size = 416,
    n = size * size,
    count = 3549,
    rgba = new Uint8ClampedArray(n * 4);
  rgba.set([12, 34, 56, 255]);
  const planes = packBGR(rgba, undefined, size);
  assert.equal(planes.length, n * 3);
  assert.deepEqual([planes[0], planes[n], planes[n * 2]], [56, 34, 12]);
  assert.deepEqual(geometry(832, 416, size), {
    ratio: 0.5,
    width: 416,
    height: 208,
  });
  const data = new Float32Array(count * 85);
  const stride = 32,
    gx = 4,
    gy = 3,
    offset = 52 ** 2 + 26 ** 2,
    p = (offset + gy * 13 + gx) * 85;
  data[p] = 0.5;
  data[p + 1] = 0.25;
  data[p + 2] = Math.log(1);
  data[p + 3] = Math.log(1.25);
  data[p + 4] = 0.8;
  data[p + 5 + 16] = 0.9;
  data[p + 5 + 18] = 0.65;
  const rows = decodeYolox(data, [1, count, 85], 832, 416, 0.05, 'sheep', size);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].categories[0].categoryName, 'sheep');
  assert.ok(Math.abs(rows[0].categories[0].score - 0.52) < 1e-6);
  const b = rows[0].boundingBox;
  for (const [key, expected] of Object.entries({
    originX: 256,
    originY: 168,
    width: 64,
    height: 80,
  }))
    assert.ok(Math.abs(b[key] - expected) < 1e-4, `${key}: ${b[key]}`);
  assert.throws(() =>
    decodeYolox(data, [1, count, 85], 832, 416, 0.05, undefined, 640),
  );
  assert.throws(() => geometry(832, 416, 512));
});
test('model integrity uses selected file, rejects incorrect manifests and preserves original pinned S hash', () => {
  const nano = detectorSpec('yolox-nano'),
    tiny = detectorSpec('yolox-tiny'),
    sha = 'a'.repeat(64);
  const manifest = {
    [nano.file]: { url: nano.url, sha256: sha, bytes: 4000000 },
  };
  assert.equal(modelDigest(nano, manifest), sha);
  assert.throws(() => modelDigest(tiny, manifest));
  assert.throws(() =>
    modelDigest(nano, {
      [nano.file]: { ...manifest[nano.file], url: tiny.url },
    }),
  );
  assert.throws(() =>
    modelDigest(nano, {
      [nano.file]: { ...manifest[nano.file], sha256: 'broken' },
    }),
  );
  assert.equal(
    modelDigest(detectorSpec('yolox-s'), {}),
    detectorSpec('yolox-s').sha256,
  );
});
test('both actual inference entrypoints pass the selected spec and tool uses actual input edge', () => {
  const src = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.match(
    src('./runtime.ts'),
    /createYolox\(\s*root,\s*backend,\s*document\.createElement\(['"]canvas['"]\),\s*spec,?\s*\)/,
  );
  assert.match(
    src('../../public/vision-worker.js'),
    /createYolox\(\s*root,\s*candidate,\s*new OffscreenCanvas\(1,\s*1\),\s*model,?\s*\)/,
  );
  assert.match(
    src('./ObjectTool.tsx'),
    /const inputEdge\s*=\s*detectorSpec\(detector\.model\)\.inputEdge/,
  );
  assert.match(src('./ObjectTool.tsx'), /models\.map\(\(?m\)?\s*=>/);
});

test('availability reflects actual installed manifest entries, not just catalog names', () => {
  const nano = detectorSpec('yolox-nano'),
    lite = detectorSpec('lite0'),
    manifest = {};
  for (const [name, url] of [...modelAssets(nano), ...modelAssets(lite)])
    manifest[name] = { url, sha256: 'a'.repeat(64), bytes: 4096 };
  assert.deepEqual(installedModelIds(manifest), ['lite0', 'yolox-nano']);
  delete manifest[lite.files.CPU];
  assert.deepEqual(installedModelIds(manifest), ['yolox-nano']);
  manifest[nano.file].url = 'https://invalid.example';
  assert.deepEqual(installedModelIds(manifest), []);
  assert.throws(() => installedModelIds(null));
});

// Test-only byte buffers and Cache API doubles exercise the actual download path,
// not the model's inference accuracy or the availability of upstream releases.
test('download verifies the selected artifact, reuses cached weights, and rejects corrupt bytes', async () => {
  const nano = detectorSpec('yolox-nano'),
    tiny = detectorSpec('yolox-tiny');
  const root = 'https://example.test/project/vision-assets/';
  const bytes = new Uint8Array(2048).fill(17),
    sha = Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString(
      'hex',
    );
  const manifest = {
    [nano.file]: { url: nano.url, sha256: sha, bytes: bytes.length },
    [tiny.file]: { url: tiny.url, sha256: sha, bytes: bytes.length },
  };
  const store = new Map(),
    calls = [];
  const previousFetch = globalThis.fetch,
    previousCaches = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  Object.defineProperty(globalThis, 'caches', {
    configurable: true,
    value: {
      open: async () => ({
        match: async (key) => store.get(key)?.clone(),
        put: async (key, response) => store.set(key, response.clone()),
        delete: async (key) => store.delete(key),
      }),
    },
  });
  try {
    globalThis.fetch = async (url) => {
      calls.push(url);
      if (url === root + 'manifest.json')
        return new Response(JSON.stringify(manifest));
      if (url === root + nano.file) return new Response(bytes);
      if (url === root + tiny.file)
        return new Response(new Uint8Array(2048).fill(99));
      throw new Error('Unexpected asset');
    };
    assert.deepEqual(new Uint8Array(await verifiedBytes(root, nano)), bytes);
    assert.deepEqual(new Uint8Array(await verifiedBytes(root, nano)), bytes);
    assert.equal(calls.filter((url) => url === root + nano.file).length, 1);
    await assert.rejects(verifiedBytes(root, tiny), /integrity check failed/);
    globalThis.fetch = async () => {
      throw new Error('Offline');
    };
    assert.deepEqual(new Uint8Array(await verifiedBytes(root, nano)), bytes);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousCaches)
      Object.defineProperty(globalThis, 'caches', previousCaches);
    else delete globalThis.caches;
  }
});
