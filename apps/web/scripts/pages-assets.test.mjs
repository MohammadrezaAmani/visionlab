import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtemp,
  writeFile,
  readFile,
  mkdir,
  rm,
  stat,
} from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { assetPlan } from './vision-asset-plan.mjs';
import { downloadAsset } from './vision-assets.mjs';
import {
  pagesFlags,
  verifiedInventory,
  stageAssets,
  verifyHttpAsset,
  mirrorConfig,
  directoryBytes,
  OCR_WORKER,
} from './pages-assets.mjs';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const entry = (url, b) => ({ url, bytes: b.length, sha256: sha(b) });
// Synthetic bytes are used only to exercise transport and integrity invariants.
const bytes = Buffer.alloc(2048, 42),
  url = 'https://example.invalid/weight.onnx';
async function temp(t) {
  const path = await mkdtemp(join(tmpdir(), 'vision-pages-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}
test('Pages standard and full profiles select the actual registry; all has 71 unique assets', () => {
  const standard = assetPlan(pagesFlags({})),
    all = assetPlan(pagesFlags({ VISIONLAB_MODEL_PROFILE: 'all' }));
  assert.equal(all.length, 71);
  assert.equal(new Set(all.map(([p]) => p)).size, 71);
  assert.ok(standard.some(([p]) => p === OCR_WORKER));
  assert.ok(standard.some(([p]) => p.includes('face_recognition_model.bin')));
  assert.ok(!standard.some(([p]) => p.includes('ram_plus_int8')));
  assert.ok(all.some(([p]) => p.includes('yolox_x.onnx')));
  assert.ok(all.some(([p]) => p.includes('ram_plus_int8')));
  assert.ok(
    !assetPlan(pagesFlags({ VISIONLAB_ENABLE_PHOTO_OCR: 'false' })).some(
      ([p]) => p === OCR_WORKER,
    ),
  );
  assert.throws(() => pagesFlags({ VISIONLAB_MODEL_PROFILE: 'typo' }));
});
test('external model configuration fails closed on partial credentials or unsafe origins', () => {
  assert.equal(mirrorConfig({}), null);
  assert.throws(
    () =>
      mirrorConfig({
        VISIONLAB_MODEL_PUBLIC_URL: 'https://assets.example.invalid/',
      }),
    /Missing/,
  );
  const env = {
    VISIONLAB_MODEL_PUBLIC_URL: 'https://assets.example.invalid/models',
    VISIONLAB_MODEL_BUCKET: 'visionlab',
    VISIONLAB_MODEL_S3_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
    AWS_ACCESS_KEY_ID: 'test',
    AWS_SECRET_ACCESS_KEY: 'test',
  };
  assert.equal(
    mirrorConfig(env).root,
    'https://assets.example.invalid/models/',
  );
  assert.throws(() =>
    mirrorConfig({
      ...env,
      VISIONLAB_MODEL_PUBLIC_URL: 'http://assets.example.invalid/',
    }),
  );
});
test('download retries transient errors, rejects HTML and leaves no partial files', async (t) => {
  const dir = await temp(t),
    path = join(dir, 'weight.onnx');
  let calls = 0;
  const got = await downloadAsset(path, 'weight.onnx', url, {
    fetcher: async () => {
      calls++;
      return calls === 1
        ? new Response('busy', { status: 503 })
        : new Response(bytes);
    },
    pause: async () => {},
  });
  assert.deepEqual(got, entry(url, bytes));
  assert.equal(calls, 2);
  assert.deepEqual(await readFile(path), bytes);
  await assert.rejects(
    downloadAsset(path, 'weight.onnx', url, {
      fetcher: async () =>
        new Response('<html>oops</html>', {
          headers: { 'content-type': 'text/html' },
        }),
      attempts: 1,
    }),
    /HTML/,
  );
  assert.deepEqual(await readFile(path), bytes);
  await assert.rejects(stat(path + '.part'), { code: 'ENOENT' });
});
test('staging excludes stale assets and mirror mode ships only the same-origin OCR worker', async (t) => {
  const dir = await temp(t),
    source = join(dir, 'source'),
    dist = join(dir, 'dist');
  await mkdir(join(source, 'photos/ocr'), { recursive: true });
  await mkdir(join(dist, 'vision-assets'), { recursive: true });
  await writeFile(join(source, 'weight.onnx'), bytes);
  await writeFile(join(source, OCR_WORKER), bytes);
  await writeFile(join(dist, 'vision-assets', 'stale.onnx'), bytes);
  const plan = [
      ['weight.onnx', url],
      [OCR_WORKER, 'https://example.invalid/worker.js'],
    ],
    inventory = Object.fromEntries(plan.map(([p, u]) => [p, entry(u, bytes)]));
  await writeFile(
    join(source, 'manifest.json'),
    JSON.stringify({ ...inventory, stale: entry(url, bytes) }),
  );
  assert.deepEqual(await verifiedInventory(source, plan), inventory);
  await stageAssets(source, dist, inventory, '');
  assert.deepEqual(
    await readFile(join(dist, 'vision-assets', 'weight.onnx')),
    bytes,
  );
  await assert.rejects(stat(join(dist, 'vision-assets', 'stale.onnx')), {
    code: 'ENOENT',
  });
  await stageAssets(source, dist, inventory, 'https://assets.example.invalid/');
  assert.deepEqual(
    await readFile(join(dist, 'vision-assets', OCR_WORKER)),
    bytes,
  );
  await assert.rejects(stat(join(dist, 'vision-assets', 'weight.onnx')), {
    code: 'ENOENT',
  });
  assert.deepEqual(
    JSON.parse(
      await readFile(join(dist, 'vision-assets', 'manifest.json'), 'utf8'),
    ),
    inventory,
  );
  assert.ok((await directoryBytes(dist)) > bytes.length);
  await writeFile(join(source, 'weight.onnx'), Buffer.alloc(2048, 1));
  await assert.rejects(verifiedInventory(source, plan), /integrity mismatch/);
});
test('public verification rejects redirects to HTML, missing CORS, bad WASM MIME and corrupt bytes', async () => {
  const origin = 'https://pages.example.invalid',
    expected = entry(url, bytes);
  const run = (name, headers, body = bytes) =>
    verifyHttpAsset(url, name, expected, {
      origin,
      fetcher: async () => new Response(body, { headers }),
    });
  await run('weight.onnx', {
    'content-type': 'application/octet-stream',
    'access-control-allow-origin': '*',
  });
  await assert.rejects(
    run('weight.onnx', {
      'content-type': 'text/html',
      'access-control-allow-origin': '*',
    }),
    /Content-Type/,
  );
  await assert.rejects(
    run('weight.onnx', { 'content-type': 'application/octet-stream' }),
    /CORS/,
  );
  await assert.rejects(
    run('runtime.wasm', {
      'content-type': 'application/octet-stream',
      'access-control-allow-origin': origin,
    }),
    /Content-Type/,
  );
  await assert.rejects(
    run(
      'weight.onnx',
      {
        'content-type': 'application/octet-stream',
        'access-control-allow-origin': origin,
      },
      Buffer.alloc(2048, 1),
    ),
    /integrity/,
  );
});
