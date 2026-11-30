import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import {
  selectModelAssets,
  modelAssets,
  installedModelIds,
} from '../src/vision/model-registry.mjs';
import { selectPhotoModels } from '../src/vision/photo-models.mjs';
const root = fileURLToPath(new URL('../dist/vision-assets/', import.meta.url));
const manifest = JSON.parse(
  await readFile(join(root, 'manifest.json'), 'utf8'),
);
const expected = selectModelAssets(['--standard']);
const installed = installedModelIds(manifest);
for (const model of expected)
  if (!installed.includes(model.id))
    throw new Error(`Missing required model in deployment: ${model.id}`);
const runtime = [
  'vision_bundle.mjs',
  'wasm/vision_wasm_internal.js',
  'wasm/vision_wasm_internal.wasm',
  'wasm/vision_wasm_nosimd_internal.js',
  'wasm/vision_wasm_nosimd_internal.wasm',
  'yolox/ort.webgpu.min.mjs',
  'yolox/ort-wasm-simd-threaded.jsep.mjs',
  'yolox/ort-wasm-simd-threaded.jsep.wasm',
];
const photos = selectPhotoModels(process.argv.slice(2));
for (const m of photos)
  for (const [path, url] of m.assets)
    if (manifest[path]?.url !== url)
      throw new Error('Missing required photo asset: ' + path);
const assets = [
  ...new Set([
    ...expected.flatMap((m) => modelAssets(m).map(([path]) => path)),
    ...runtime,
    ...photos.flatMap((m) => m.assets.map(([path]) => path)),
  ]),
];
for (const name of assets) {
  const entry = manifest[name],
    path = join(root, name);
  if (
    !entry ||
    !/^([a-f0-9]{64})$/.test(entry.sha256) ||
    !Number.isSafeInteger(entry.bytes) ||
    entry.bytes <= 0 ||
    (await stat(path)).size !== entry.bytes
  )
    throw new Error(`Missing or invalid deployed asset: ${name}`);
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  if (hash.digest('hex') !== entry.sha256)
    throw new Error(`Deployed model/runtime checksum mismatch: ${name}`);
}
console.log(
  `Verified ${expected.length} standard detector graphs and ${assets.length} model/runtime files against the deployment manifest.`,
);
