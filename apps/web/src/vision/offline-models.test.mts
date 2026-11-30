import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createContext, runInContext } from 'node:vm';
import { readFileSync } from 'node:fs';
import { models, detectorSpec, modelAssets } from './model-registry.mjs';
import {
  available,
  cacheKey,
  cachedPaths,
  downloadModel,
  removeModel,
  requiredPaths,
  runtimePaths,
  validateInventory,
  downloadAssets,
  removeAssets,
  photoRequiredPaths,
  photoAvailable,
  type Inventory,
} from './offline-models.ts';
import { photoModel } from './photo-models.mjs';
import {
  pwaManifest,
  pwaServiceWorker,
  devAssetServiceWorker,
} from '../../pwaBuild.ts';
import { locales } from '../i18n/registry.ts';
import { preferencesCopy } from '../app/preferences-copy.ts';
const root = 'https://test.invalid/repo/vision-assets/';
// Test-only CacheStorage double with real Response byte streams and cryptographic hashes.
function storage() {
  const entries = new Map<string, Response>();
  const key = (r: RequestInfo | URL) =>
    r instanceof Request ? r.url : String(r);
  const cache = {
    match: async (r: RequestInfo | URL) => entries.get(key(r))?.clone(),
    put: async (r: RequestInfo | URL, v: Response) => {
      entries.set(key(r), v.clone());
    },
    delete: async (r: RequestInfo | URL) => entries.delete(key(r)),
    keys: async () => [...entries.keys()].map((k) => new Request(k)),
    addAll: async () => {},
  } as unknown as Cache;
  return { cache, entries };
}
async function fixture() {
  const bytes = new Uint8Array(2048).fill(37),
    sha = Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString(
      'hex',
    );
  const nano = detectorSpec('yolox-nano'),
    tiny = detectorSpec('yolox-tiny'),
    inventory: Inventory = {};
  for (const [p, url] of [...modelAssets(nano), ...modelAssets(tiny)])
    inventory[p] = { url, sha256: sha, bytes: bytes.length };
  for (const p of runtimePaths.yolox)
    inventory[p] = {
      url: 'https://example.invalid/' + p,
      sha256: sha,
      bytes: bytes.length,
    };
  return { bytes, nano, tiny, inventory };
}
test('inventory requires actual weights and runtime, validates manifest and all ten entries have localized settings labels', async () => {
  const { inventory, nano } = await fixture();
  assert.ok(available(nano, validateInventory(inventory)));
  delete inventory[runtimePaths.yolox[0]!];
  assert.equal(available(nano, inventory), false);
  assert.throws(() => validateInventory([]));
  assert.equal(models.length, 10);
  for (const locale of locales)
    assert.ok(
      preferencesCopy(locale).iosInstall && preferencesCopy(locale).models,
    );
});
test('downloads verified bytes, reuses shared runtime, removes only selected weights and rejects corrupt or cancelled downloads', async () => {
  const { bytes, nano, tiny, inventory } = await fixture(),
    { cache } = storage(),
    calls: string[] = [],
    old = globalThis.fetch;
  try {
    globalThis.fetch = async (input) => {
      calls.push(String(input));
      return new Response(bytes);
    };
    let last = 0;
    await downloadModel(
      root,
      nano,
      inventory,
      cache,
      new AbortController().signal,
      (n) => {
        last = n;
      },
    );
    assert.equal(last, requiredPaths(nano).length * bytes.length);
    assert.equal(calls.length, 4);
    assert.equal((await cachedPaths(root, inventory, cache)).size, 4);
    await downloadModel(
      root,
      tiny,
      inventory,
      cache,
      new AbortController().signal,
      () => {},
    );
    assert.equal(calls.length, 5);
    await removeModel(root, nano, cache);
    assert.equal((await cachedPaths(root, inventory, cache)).size, 4);
    globalThis.fetch = async () =>
      new Response(new Uint8Array(bytes.length).fill(7));
    await assert.rejects(
      downloadModel(
        root,
        nano,
        inventory,
        cache,
        new AbortController().signal,
        () => {},
      ),
      /Integrity check/,
    );
    assert.equal((await cachedPaths(root, inventory, cache)).size, 4);
    const c = new AbortController();
    c.abort();
    await assert.rejects(
      downloadModel(root, nano, inventory, cache, c.signal, () => {}),
      { name: 'AbortError' },
    );
  } finally {
    globalThis.fetch = old;
  }
});
test('generated production and dev worker use the same verified cache, serve local assets offline and do not cache arbitrary URLs', async () => {
  const { bytes, nano, inventory } = await fixture();
  for (const code of [
    pwaServiceWorker('/repo/', ['object-detection/index.html'], 'test'),
    devAssetServiceWorker('/repo/'),
  ]) {
    const { cache } = storage(),
      handlers = new Map<string, (e: any) => void>();
    await cache.put(
      root + 'manifest.json',
      new Response(JSON.stringify(inventory)),
    );
    const path = requiredPaths(nano)[0]!;
    await cache.put(
      cacheKey(root, path, inventory[path]!),
      new Response(bytes),
    );
    const scope = {
      registration: { scope: 'https://test.invalid/repo/' },
      location: { origin: 'https://test.invalid' },
      addEventListener: (n: string, h: (e: any) => void) => handlers.set(n, h),
    };
    const context = createContext({
      self: scope,
      caches: { open: async () => cache, match: async () => undefined },
      URL,
      Response,
      Request,
      crypto,
      fetch: async () => {
        throw new Error('offline');
      },
      console,
    });
    runInContext(code, context);
    let result: Promise<Response> | undefined;
    handlers.get('fetch')!({
      request: new Request(root + path),
      respondWith: (v: Promise<Response>) => {
        result = v;
      },
      waitUntil: () => {},
    });
    assert.ok(result);
    assert.deepEqual(
      new Uint8Array(await (await result!).arrayBuffer()),
      bytes,
    );
    result = undefined;
    handlers.get('fetch')!({
      request: new Request(root + 'unknown.onnx'),
      respondWith: (v: Promise<Response>) => {
        result = v;
      },
    });
    assert.equal(result, undefined);
  }
});
test('manifest scoped to root and repository; real app icon files and Apple metadata exist', () => {
  for (const base of ['/', '/repo/']) {
    const manifest = pwaManifest(base);
    assert.equal(manifest.id, base);
    assert.equal(manifest.scope, base);
    assert.equal(manifest.start_url, base);
    assert.ok(
      manifest.shortcuts.some((s) => s.url === `${base}photo-organizer/`),
    );
    for (const i of manifest.icons) {
      const data = readFileSync(
        new URL('../../public/' + i.src.slice(base.length), import.meta.url),
      );
      const [w, h] = i.sizes.split('x').map(Number);
      assert.equal(data.readUInt32BE(16), w);
      assert.equal(data.readUInt32BE(20), h);
    }
  }
  const icon = readFileSync(
    new URL('../../public/apple-touch-icon.png', import.meta.url),
  );
  assert.equal(icon.readUInt32BE(16), 180);
  assert.equal(icon.readUInt32BE(20), 180);
  const html = readFileSync(
    new URL('../../index.html', import.meta.url),
    'utf8',
  );
  assert.match(html, /apple-touch-icon/);
  assert.match(html, /favicon\.ico/);
});

test('photo classifier and detector share verified runtime cache and removal preserves shared runtime', async () => {
  const { cache } = storage(),
    bytes = new Uint8Array(2048).fill(31),
    sha = Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString(
      'hex',
    ),
    classifier = photoModel('classification'),
    model = detectorSpec('lite0'),
    inventory: Inventory = {};
  for (const [p, url] of [...modelAssets(model), ...classifier.assets])
    inventory[p] = { url, sha256: sha, bytes: bytes.length };
  for (const p of runtimePaths.mediapipe)
    inventory[p] = {
      url: 'https://example.invalid/' + p,
      sha256: sha,
      bytes: bytes.length,
    };
  assert.ok(photoAvailable(classifier, inventory));
  const calls: string[] = [],
    old = globalThis.fetch;
  try {
    globalThis.fetch = async (input) => {
      calls.push(String(input));
      return new Response(bytes);
    };
    await downloadModel(
      root,
      model,
      inventory,
      cache,
      new AbortController().signal,
      () => {},
    );
    const n = calls.length;
    await downloadAssets(
      root,
      photoRequiredPaths(classifier),
      inventory,
      cache,
      new AbortController().signal,
      () => {},
    );
    assert.equal(calls.length, n + classifier.assets.length);
    await removeAssets(
      root,
      classifier.assets.map(([p]) => p),
      cache,
    );
    assert.equal(
      (await cachedPaths(root, inventory, cache)).size,
      requiredPaths(model).length,
    );
  } finally {
    globalThis.fetch = old;
  }
});

test('external asset pack uses the same verified cache for the model host and same-origin OCR worker', async () => {
  const external =
      'https://models.example.invalid/visionlab/revision/vision-assets/',
    path = 'photos/ocr/worker.min.js',
    bytes = new Uint8Array(2048).fill(42),
    sha = Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString(
      'hex',
    ),
    inventory: Inventory = {
      [path]: {
        url: 'https://source.invalid/worker.js',
        sha256: sha,
        bytes: bytes.length,
      },
    },
    { cache } = storage(),
    handlers = new Map<string, (e: any) => void>();
  await cache.put(
    external + 'manifest.json',
    new Response(JSON.stringify(inventory)),
  );
  await cache.put(
    cacheKey(external, path, inventory[path]!),
    new Response(bytes),
  );
  const scope = {
    registration: { scope: 'https://test.invalid/repo/' },
    location: { origin: 'https://test.invalid' },
    addEventListener: (n: string, h: (e: any) => void) => handlers.set(n, h),
  };
  runInContext(
    pwaServiceWorker('/repo/', [], 'test', external),
    createContext({
      self: scope,
      caches: { open: async () => cache, match: async () => undefined },
      URL,
      Response,
      Request,
      crypto,
      fetch: async () => {
        throw Error('offline');
      },
      console,
    }),
  );
  for (const url of [root + path, external + path]) {
    let result: Promise<Response> | undefined;
    handlers.get('fetch')!({
      request: new Request(url),
      respondWith: (v: Promise<Response>) => {
        result = v;
      },
      waitUntil: () => {},
    });
    assert.ok(result);
    assert.deepEqual(
      new Uint8Array(await (await result!).arrayBuffer()),
      bytes,
    );
  }
});
