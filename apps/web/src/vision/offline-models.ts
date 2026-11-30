import { models, modelAssets, type ModelSpec } from './model-registry.mjs';
import {
  photoModels,
  smallPhotoAsset,
  type PhotoModelSpec,
} from './photo-models.mjs';
export const MODEL_CACHE = 'visionlab-model-weights-v1';
export const runtimePaths = {
  mediapipe: [
    'vision_bundle.mjs',
    ...['vision_wasm_internal', 'vision_wasm_nosimd_internal'].flatMap((n) =>
      ['js', 'wasm'].map((ext) => `wasm/${n}.${ext}`),
    ),
  ],
  yolox: [
    'ort.webgpu.min.mjs',
    'ort-wasm-simd-threaded.jsep.mjs',
    'ort-wasm-simd-threaded.jsep.wasm',
  ].map((n) => 'yolox/' + n),
};
export const allowedPaths = [
  ...new Set([
    ...Object.values(runtimePaths).flat(),
    ...models.flatMap((m) => modelAssets(m).map(([path]) => path)),
    ...photoModels.flatMap((m) => m.assets.map(([path]) => path)),
  ]),
];
export type Entry = { url: string; sha256: string; bytes: number };
export type Inventory = Record<string, Entry>;
export function validateInventory(value: unknown): Inventory {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid model inventory');
  const source = value as Record<string, Partial<Entry> | undefined>,
    result: Inventory = {};
  for (const path of allowedPaths) {
    const e = source[path];
    if (
      e &&
      typeof e.url === 'string' &&
      typeof e.sha256 === 'string' &&
      /^[a-f0-9]{64}$/.test(e.sha256) &&
      typeof e.bytes === 'number' &&
      Number.isSafeInteger(e.bytes) &&
      e.bytes > (smallPhotoAsset(path) ? 0 : 1000)
    )
      result[path] = { url: e.url, sha256: e.sha256, bytes: e.bytes };
  }
  return result;
}
export function requiredPaths(model: ModelSpec) {
  return [...modelAssets(model).map(([p]) => p), ...runtimePaths[model.family]];
}
export function available(model: ModelSpec, inventory: Inventory) {
  return (
    requiredPaths(model).every((p) => !!inventory[p]) &&
    modelAssets(model).every(
      ([p, url]) =>
        inventory[p]?.url === url &&
        (!(model.family === 'yolox' && model.sha256) ||
          inventory[p]?.sha256 === model.sha256),
    )
  );
}
export function photoRequiredPaths(model: PhotoModelSpec) {
  return [
    ...model.assets.map(([p]) => p),
    ...(model.id === 'classification'
      ? runtimePaths.mediapipe
      : model.id === 'ram'
        ? runtimePaths.yolox
        : []),
  ];
}
export function photoAvailable(model: PhotoModelSpec, inventory: Inventory) {
  return (
    photoRequiredPaths(model).every((p) => !!inventory[p]) &&
    model.assets.every(([p, url]) => inventory[p]?.url === url)
  );
}
export function cacheKey(root: string, path: string, entry: Entry) {
  return new URL(path, root).href + '?sha256=' + entry.sha256;
}
export async function loadInventory(
  root: string,
  signal?: AbortSignal,
): Promise<Inventory> {
  const url = new URL('manifest.json', root).href;
  let cache: Cache | undefined;
  try {
    cache = await globalThis.caches?.open(MODEL_CACHE);
  } catch {
    /* network still usable */
  }
  try {
    const r = await fetch(url, { cache: 'no-cache', signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const inventory = validateInventory(await r.json());
    try {
      await cache?.put(
        url,
        new Response(JSON.stringify(inventory), {
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    } catch {}
    return inventory;
  } catch (e) {
    if (signal?.aborted) throw e;
    const r = await cache?.match(url);
    if (!r) throw e;
    return validateInventory(await r.json());
  }
}
export async function cachedPaths(
  root: string,
  inventory: Inventory,
  cache: Cache,
) {
  const results = await Promise.all(
    Object.entries(inventory).map(
      async ([p, e]) =>
        [p, !!(await cache.match(cacheKey(root, p, e)))] as const,
    ),
  );
  return new Set(results.filter(([, hit]) => hit).map(([p]) => p));
}
export function assetMime(path: string) {
  return path.endsWith('.wasm')
    ? 'application/wasm'
    : /\.m?js$/.test(path)
      ? 'application/javascript'
      : path.endsWith('.json')
        ? 'application/json'
        : path.endsWith('/LICENSE')
          ? 'text/plain'
          : 'application/octet-stream';
}
export async function validBytes(bytes: ArrayBuffer, entry: Entry) {
  if (bytes.byteLength !== entry.bytes) return false;
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return (
    Array.from(new Uint8Array(digest), (n) =>
      n.toString(16).padStart(2, '0'),
    ).join('') === entry.sha256
  );
}
export async function downloadModel(
  root: string,
  model: ModelSpec,
  inventory: Inventory,
  cache: Cache,
  signal: AbortSignal,
  onProgress: (done: number, total: number) => void,
) {
  if (!available(model, inventory)) throw new Error('Model unavailable');
  return downloadAssets(
    root,
    requiredPaths(model),
    inventory,
    cache,
    signal,
    onProgress,
  );
}
export async function downloadAssets(
  root: string,
  paths: readonly string[],
  inventory: Inventory,
  cache: Cache,
  signal: AbortSignal,
  onProgress: (done: number, total: number) => void,
) {
  if (paths.some((p) => !inventory[p] || !allowedPaths.includes(p)))
    throw new Error('Model unavailable');
  const missing: string[] = [];
  for (const p of new Set(paths)) {
    const e = inventory[p]!;
    if (!(await cache.match(cacheKey(root, p, e)))) missing.push(p);
  }
  const total = missing.reduce((n, p) => n + inventory[p]!.bytes, 0);
  let done = 0;
  onProgress(done, total);
  for (const path of missing) {
    signal.throwIfAborted();
    const e = inventory[path]!,
      url = new URL(path, root);
    url.searchParams.set('vision-download', e.sha256);
    const response = await fetch(url, { signal, cache: 'no-store' });
    if (
      !response.ok ||
      response.headers.get('content-type')?.includes('text/html')
    )
      throw new Error(`HTTP ${response.status}: ${path}`);
    const bytes = new Uint8Array(e.bytes);
    let offset = 0;
    const reader = response.body?.getReader();
    if (!reader) throw new Error('Download stream unavailable');
    try {
      while (true) {
        signal.throwIfAborted();
        const chunk = await reader.read();
        if (chunk.done) break;
        if (offset + chunk.value.length > bytes.length)
          throw new Error('Unexpected download size');
        bytes.set(chunk.value, offset);
        offset += chunk.value.length;
        onProgress(done + offset, total);
      }
    } finally {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
    if (offset !== e.bytes || !(await validBytes(bytes.buffer, e)))
      throw new Error(`Integrity check failed: ${path}`);
    signal.throwIfAborted();
    await cache.put(
      cacheKey(root, path, e),
      new Response(bytes, {
        headers: {
          'Content-Type': assetMime(path),
          'Content-Length': String(e.bytes),
        },
      }),
    );
    done += e.bytes;
    onProgress(done, total);
  }
}
export async function removeModel(
  root: string,
  model: ModelSpec,
  cache: Cache,
) {
  return removeAssets(
    root,
    modelAssets(model).map(([p]) => p),
    cache,
  );
}
export async function removeAssets(
  root: string,
  paths: readonly string[],
  cache: Cache,
) {
  for (const path of paths) {
    // Remove old revisions of this model too, but never shared runtimes or another deployment.
    const url = new URL(path, root).href;
    for (const request of await cache.keys())
      if (request.url.startsWith(url + '?sha256=')) await cache.delete(request);
  }
}
