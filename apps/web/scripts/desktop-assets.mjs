import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import {
  cp,
  link,
  copyFile,
  mkdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
  mkdtemp,
} from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
  detectorSpec,
  modelAssets,
  models,
} from '../src/vision/model-registry.mjs';
import {
  selectPhotoModels,
  smallPhotoAsset,
} from '../src/vision/photo-models.mjs';
const web = fileURLToPath(new URL('../', import.meta.url));
const mediaRuntime = [
  'vision_bundle.mjs',
  ...['vision_wasm_internal', 'vision_wasm_nosimd_internal'].flatMap((n) =>
    ['js', 'wasm'].map((ext) => `wasm/${n}.${ext}`),
  ),
];
const ortRuntime = [
  'ort.webgpu.min.mjs',
  'ort-wasm-simd-threaded.jsep.mjs',
  'ort-wasm-simd-threaded.jsep.wasm',
].map((n) => 'yolox/' + n);
export function desktopModels(value = '') {
  const requested =
    value === 'all'
      ? models.map((m) => m.id)
      : value === 'standard'
        ? models.filter((m) => !m.optional).map((m) => m.id)
        : value
          ? value.split(',').map((s) => s.trim())
          : ['yolox-nano', 'yolox-s'];
  // Always ship the actual automatic models and label-review fallback.
  return [...new Set(['lite0', 'lite2', 'yolox-s', ...requested])].map(
    detectorSpec,
  );
}
export function selectedPaths(selected, photos = []) {
  return [
    ...new Set([
      ...photos.flatMap((m) => m.assets.map(([p]) => p)),
      ...selected.flatMap((m) => modelAssets(m).map(([p]) => p)),
      ...(selected.some((m) => m.family === 'mediapipe') ||
      photos.some((m) => m.id === 'classification')
        ? mediaRuntime
        : []),
      ...(selected.some((m) => m.family === 'yolox') ||
      photos.some((m) => m.id === 'ram')
        ? ortRuntime
        : []),
    ]),
  ];
}
async function hashFile(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}
export async function stageDesktopAssets(
  publicDir,
  destination,
  selected,
  photos = [],
) {
  const assets = join(publicDir, 'vision-assets');
  const inventory = JSON.parse(
    await readFile(join(assets, 'manifest.json'), 'utf8'),
  );
  const weights = new Map([
    ...selected.flatMap(modelAssets),
    ...photos.flatMap((m) => m.assets),
  ]);
  const output = {};
  const temp = await mkdtemp(destination + '-');
  try {
    // Keep the web source intact. Do not stage unrelated downloaded models or .part files.
    await cp(publicDir, temp, {
      recursive: true,
      filter: (src) =>
        src !== assets &&
        !src.startsWith(assets + '/') &&
        !src.startsWith(assets + '\\'),
    });
    for (const path of selectedPaths(selected, photos)) {
      const entry = inventory[path];
      const source = join(assets, path),
        dest = join(temp, 'vision-assets', path);
      if (
        !entry ||
        !Number.isSafeInteger(entry.bytes) ||
        entry.bytes <= (smallPhotoAsset(path) ? 0 : 1000) ||
        !/^[a-f0-9]{64}$/.test(entry.sha256) ||
        typeof entry.url !== 'string' ||
        (weights.has(path) && weights.get(path) !== entry.url)
      )
        throw new Error('Missing or invalid desktop asset: ' + path);
      if (
        (await stat(source)).size !== entry.bytes ||
        (await hashFile(source)) !== entry.sha256
      )
        throw new Error('Desktop asset failed integrity check: ' + path);
      await mkdir(dirname(dest), { recursive: true });
      try {
        await link(source, dest);
      } catch {
        await copyFile(source, dest);
      }
      output[path] = entry;
    }
    await writeFile(
      join(temp, 'vision-assets', 'manifest.json'),
      JSON.stringify(output, null, 2) + '\n',
    );
    await rm(destination, { recursive: true, force: true });
    await rename(temp, destination);
    return output;
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const selected = desktopModels(process.env.VISIONLAB_DESKTOP_MODELS);
  const mode = process.env.VISIONLAB_DESKTOP_PHOTOS ?? 'tags';
  if (!['none', 'tags', 'all'].includes(mode))
    throw new Error('VISIONLAB_DESKTOP_PHOTOS must be none, tags or all');
  const flags =
    mode === 'all'
      ? ['--photos', '--photo-intelligence', '--photo-ram']
      : mode === 'tags'
        ? ['--photo-tags']
        : [];
  const photos = selectPhotoModels(flags);
  const result = spawnSync(
    process.execPath,
    [
      join(web, 'scripts', 'vision-assets.mjs'),
      ...selected.map((m) => '--model=' + m.id),
      ...flags,
    ],
    { cwd: web, stdio: 'inherit' },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
  const output = await stageDesktopAssets(
    join(web, 'public'),
    join(web, '.desktop-public'),
    selected,
    photos,
  );
  console.log(
    `Desktop assets ready: ${selected.length} models, ${(Object.values(output).reduce((n, e) => n + e.bytes, 0) / 1e6).toFixed(1)} MB`,
  );
}
