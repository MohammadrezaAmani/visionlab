import {
  mkdir,
  readFile,
  writeFile,
  rename,
  rm,
  stat,
  open,
} from 'node:fs/promises';
import { createReadStream, createWriteStream } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { assetPlan } from './vision-asset-plan.mjs';
import { smallPhotoAsset } from '../src/vision/photo-models.mjs';
const root = fileURLToPath(
  new URL('../public/vision-assets/', import.meta.url),
);
export const pinnedHashes = {
  'photos/ram/ram_plus_int8.onnx':
    '44836da6724dcbdd7446632599c190426af96bd47d4457d47d876b019e10f8bd',
  'photos/ram/ram_tag_list.txt':
    '5d96d2f7225527480ad773aaac76b6e5c08a18adf6eae9ca7d2ab923d5e7bd8b',
  'photos/ram/ram_tag_list_threshold.txt':
    'b6f81d0de1bc7f9c251af512c413eae976c77dbfbadf700d4e3d90510f4c6447',
  'yolox/yolox_s.onnx':
    'c5c2d13e59ae883e6af3b45daea64af4833a4951c92d116ec270d9ddbe998063',
  'efficientdet-lite2-int8.tflite':
    'b3f50554cb0ea559e90328845f7d9ba4d13c8bff372914d24e06bc8bb72fa896',
  'efficientdet-lite2-fp32.tflite':
    'ad2abbf2b4e10585e15176fd7b5ef03c28dda959ae26fc142549fdd1814db91d',
};
function valid(name, b, bytes, digest) {
  if (smallPhotoAsset(name)) {
    try {
      return !!JSON.parse(b.toString()) && b.length > 0;
    } catch {
      return false;
    }
  }
  if (name.endsWith('.traineddata.gz'))
    return bytes > 1000 && b[0] === 31 && b[1] === 139;
  if (name.endsWith('-weights_manifest.json')) {
    try {
      const manifest = JSON.parse(b.toString());
      const shard = name
        .split('/')
        .pop()
        .replace('-weights_manifest.json', '.bin');
      return (
        Array.isArray(manifest) &&
        manifest.length > 0 &&
        manifest.every(
          (g) =>
            Array.isArray(g.paths) &&
            g.paths.length > 0 &&
            g.paths.every((p) => p === shard) &&
            Array.isArray(g.weights) &&
            g.weights.length > 0,
        )
      );
    } catch {
      return false;
    }
  }
  if (name.endsWith('/LICENSE'))
    return bytes > 1000 && b.toString().includes('MIT License');
  if (pinnedHashes[name] && digest !== pinnedHashes[name]) return false;
  if (name.endsWith('.wasm'))
    return (
      bytes > 100000 && b.subarray(0, 4).equals(Buffer.from([0, 97, 115, 109]))
    );
  if (name.endsWith('.tflite'))
    return bytes > 100000 && b.subarray(4, 8).toString() === 'TFL3';
  return bytes > 1000 && !/^\s*<!?html/i.test(b.subarray(0, 100).toString());
}

export async function inspectAsset(path, name) {
  const { size: bytes } = await stat(path);
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  const sha256 = hash.digest('hex');
  let head;
  if (name.endsWith('.json') || name.endsWith('/LICENSE'))
    head = await readFile(path);
  else {
    const f = await open(path, 'r');
    try {
      head = Buffer.alloc(Math.min(bytes, 4096));
      await f.read(head, 0, head.length, 0);
    } finally {
      await f.close();
    }
  }
  if (!valid(name, head, bytes, sha256)) throw Error(`Invalid ${name}`);
  return { bytes, sha256 };
}
export async function downloadAsset(
  path,
  name,
  url,
  { fetcher = fetch, attempts = 4, pause = delay } = {},
) {
  await mkdir(dirname(path), { recursive: true });
  const part = path + '.part';
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetcher(url, {
        signal: AbortSignal.timeout(900000),
      });
      if (!response.ok || !response.body)
        throw Error(`${url}: HTTP ${response.status}`);
      if (response.headers.get('content-type')?.includes('text/html'))
        throw Error(`HTML returned instead of ${name}`);
      await pipeline(Readable.fromWeb(response.body), createWriteStream(part));
      const entry = await inspectAsset(part, name);
      await rename(part, path);
      return { url, ...entry };
    } catch (e) {
      console.warn(`Download ${name} (${attempt}/${attempts}): ${e.message}`);
      if (attempt === attempts) throw e;
    } finally {
      await rm(part, { force: true });
    }
    await pause(1000 * 2 ** (attempt - 1));
  }
}
export async function installAssets(directory, files) {
  let entries = {};
  try {
    entries = JSON.parse(
      await readFile(join(directory, 'manifest.json'), 'utf8'),
    );
  } catch {}
  await mkdir(directory, { recursive: true });
  for (const [name, url] of files) {
    const path = join(directory, name);
    let entry;
    try {
      const info = await inspectAsset(path, name);
      if (
        entries[name]?.url === url &&
        entries[name]?.sha256 === info.sha256 &&
        entries[name]?.bytes === info.bytes
      )
        entry = { url, ...info };
    } catch {}
    if (!entry) {
      console.log('Downloading ' + name);
      entry = await downloadAsset(path, name, url);
    } else console.log('Verified cached ' + name);
    entries[name] = entry;
    await writeFile(
      join(directory, 'manifest.json.part'),
      JSON.stringify(entries, null, 2) + '\n',
    );
    await rename(
      join(directory, 'manifest.json.part'),
      join(directory, 'manifest.json'),
    );
  }
  return entries;
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const args = process.argv.slice(2);
  const files = assetPlan(args.filter((a) => a !== '--list-assets'));
  if (args.includes('--list-assets'))
    console.log(JSON.stringify(files, null, 2));
  else {
    await installAssets(root, files);
    console.log('Vision assets ready.');
  }
}
