// YOLOX official ONNX exports, Megvii (Apache-2.0). See docs/vision-yolox.md.
export const SIZE = 640;
export const MODEL_SHA =
  'c5c2d13e59ae883e6af3b45daea64af4833a4951c92d116ec270d9ddbe998063';
const labels =
  'person,bicycle,car,motorcycle,airplane,bus,train,truck,boat,traffic light,fire hydrant,stop sign,parking meter,bench,bird,cat,dog,horse,sheep,cow,elephant,bear,zebra,giraffe,backpack,umbrella,handbag,tie,suitcase,frisbee,skis,snowboard,sports ball,kite,baseball bat,baseball glove,skateboard,surfboard,tennis racket,bottle,wine glass,cup,fork,knife,spoon,bowl,banana,apple,sandwich,orange,broccoli,carrot,hot dog,pizza,donut,cake,chair,couch,potted plant,bed,dining table,toilet,tv,laptop,mouse,remote,keyboard,cell phone,microwave,oven,toaster,sink,refrigerator,book,clock,vase,scissors,teddy bear,hair drier,toothbrush'.split(
    ',',
  );
export function geometry(width, height, size = SIZE) {
  if (![416, 640].includes(size))
    throw new Error('Unsupported YOLOX input size');
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 1 ||
    height < 1
  )
    throw new Error('Invalid image dimensions');
  const ratio = Math.min(size / width, size / height);
  return {
    ratio,
    width: Math.max(1, Math.floor(width * ratio)),
    height: Math.max(1, Math.floor(height * ratio)),
  };
}
// OpenCV reference uses unnormalized BGR, planar float32, top-left letterbox with 114 padding.
export function packBGR(rgba, out, size = SIZE) {
  if (![416, 640].includes(size))
    throw new Error('Unsupported YOLOX input size');
  const n = size * size;
  out ??= new Float32Array(n * 3);
  if (rgba.length !== 4 * n || out.length !== 3 * n)
    throw new Error('Invalid YOLOX input');
  for (let i = 0; i < n; i++) {
    out[i] = rgba[i * 4 + 2];
    out[i + n] = rgba[i * 4 + 1];
    out[i + 2 * n] = rgba[i * 4];
  }
  return out;
}
function iou(a, b) {
  const n =
    Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return n / (a.width * a.height + b.width * b.height - n) || 0;
}
export function decodeYolox(
  data,
  dims,
  width,
  height,
  minScore = 0.05,
  target,
  size = SIZE,
) {
  const { ratio } = geometry(width, height, size),
    count = [8, 16, 32].reduce((n, stride) => n + (size / stride) ** 2, 0);
  if (
    dims.length !== 3 ||
    dims[0] !== 1 ||
    dims[1] !== count ||
    dims[2] !== 85 ||
    data.length !== count * 85
  )
    throw new Error('Unexpected YOLOX output shape');
  if (!Number.isFinite(minScore) || minScore < 0 || minScore > 1)
    throw new Error('Invalid score threshold');
  const targetIndex = target ? labels.indexOf(target) : -1;
  if (target && targetIndex < 0) throw new Error('Unknown target category');
  const rows = [];
  let row = 0;
  for (const stride of [8, 16, 32]) {
    const side = size / stride;
    for (let gy = 0; gy < side; gy++)
      for (let gx = 0; gx < side; gx++, row++) {
        const p = row * 85,
          objectness = data[p + 4];
        if (
          !Number.isFinite(objectness) ||
          objectness < minScore ||
          objectness > 1
        )
          continue;
        let cls = -1,
          best = 0;
        for (let k = 0; k < 80; k++) {
          if (targetIndex >= 0 && k !== targetIndex) continue;
          const c = data[p + 5 + k];
          if (Number.isFinite(c) && c > best && c <= 1) {
            best = c;
            cls = k;
          }
        }
        const score = objectness * best;
        if (cls < 0 || score < minScore) continue;
        const cx = ((data[p] + gx) * stride) / ratio,
          cy = ((data[p + 1] + gy) * stride) / ratio,
          w = (Math.exp(data[p + 2]) * stride) / ratio,
          h = (Math.exp(data[p + 3]) * stride) / ratio;
        if (![cx, cy, w, h].every(Number.isFinite) || w <= 0 || h <= 0)
          continue;
        const x = Math.max(0, cx - w / 2),
          y = Math.max(0, cy - h / 2),
          right = Math.min(width, cx + w / 2),
          bottom = Math.min(height, cy + h / 2);
        if (right <= x || bottom <= y) continue;
        rows.push({
          score,
          label: labels[cls],
          box: { x, y, width: right - x, height: bottom - y },
        });
      }
  }
  // Class-aware NMS preserves distinct categories such as person and bicycle. Counter applies separate, strict location de-duplication.
  const kept = [];
  for (const r of rows.sort((a, b) => b.score - a.score)) {
    if (!kept.some((k) => k.label === r.label && iou(k.box, r.box) > 0.45))
      kept.push(r);
  }
  return kept.map(({ score, label, box: b }) => ({
    categories: [{ categoryName: label, score }],
    boundingBox: {
      originX: b.x,
      originY: b.y,
      width: b.width,
      height: b.height,
    },
  }));
}
// The installer records the SHA-256 of each downloaded, versioned upstream asset.
// YOLOX-S additionally retains its independently pinned hash. Other model hashes
// are trusted from the same-origin installation manifest, not independent pins.
export function modelDigest(spec, manifest) {
  const entry = manifest?.[spec.file];
  if (spec.sha256) return spec.sha256;
  if (
    !entry ||
    entry.url !== spec.url ||
    !/^([a-f0-9]{64})$/.test(entry.sha256) ||
    !Number.isSafeInteger(entry.bytes) ||
    entry.bytes < 1000
  )
    throw new Error(`${spec.label} model not installed or manifest invalid.`);
  return entry.sha256;
}
export async function verifiedBytes(root, spec) {
  const url = new URL(spec.file, root).href,
    manifestURL = new URL('manifest.json', root).href;
  let cache, manifest;
  const origin = new URL(root),
    bundled =
      origin.protocol === 'tauri:' || origin.hostname === 'tauri.localhost';
  if (!bundled)
    try {
      cache = await globalThis.caches?.open('visionlab-model-weights-v1');
    } catch {
      /* optional browser cache */
    }
  if (!spec.sha256) {
    let response;
    try {
      response = await fetch(manifestURL, { cache: 'no-cache' });
      if (!response.ok) throw new Error('Manifest unavailable');
    } catch (e) {
      response = await cache?.match(manifestURL);
      if (!response) throw e;
    }
    manifest = await response.json();
  }
  const sha = modelDigest(spec, manifest),
    cacheKey = url + '?sha256=' + sha;
  const verify = async (bytes) => {
    if (!globalThis.crypto?.subtle)
      throw new Error(
        'Secure context required for model integrity verification',
      );
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return (
      Array.from(new Uint8Array(digest), (n) =>
        n.toString(16).padStart(2, '0'),
      ).join('') === sha
    );
  };
  const remember = async (bytes) => {
    try {
      if (cache) {
        await cache.put(
          cacheKey,
          new Response(bytes, {
            headers: { 'Content-Type': 'application/octet-stream' },
          }),
        );
        if (manifest)
          await cache.put(
            manifestURL,
            new Response(JSON.stringify(manifest), {
              headers: { 'Content-Type': 'application/json' },
            }),
          );
      }
    } catch {
      /* storage quota */
    }
  };
  if (cache) {
    try {
      const response = await cache.match(cacheKey);
      if (response) {
        const bytes = await response.arrayBuffer();
        if (await verify(bytes)) {
          if (manifest)
            try {
              await cache.put(
                manifestURL,
                new Response(JSON.stringify(manifest)),
              );
            } catch {}
          return bytes;
        }
        await cache.delete(cacheKey);
      }
    } catch {
      /* fetch verified asset below */
    }
  }
  const response = await fetch(url, { cache: 'force-cache' });
  if (
    !response.ok ||
    (response.headers.get('content-type') || '').includes('text/html')
  )
    throw new Error(`${spec.label} model unavailable.`);
  const bytes = await response.arrayBuffer();
  if (!(await verify(bytes)))
    throw new Error(`${spec.label} model integrity check failed.`);
  await remember(bytes);
  return bytes;
}
let ortPromise;
export async function createYolox(root, backend, canvas, spec) {
  const size = spec.inputEdge;
  if (![416, 640].includes(size) || spec.family !== 'yolox')
    throw new Error('Unsupported YOLOX model contract');
  if (backend === 'GPU' && !(await globalThis.navigator?.gpu?.requestAdapter()))
    throw new Error('WebGPU is not available');
  const runtime = new URL('yolox/', root).href,
    weights = await verifiedBytes(root, spec);
  // Keep runtime and WASM on the same pinned release. No model or photo is sent to an external inference service.
  if (!ortPromise)
    ortPromise = import(runtime + 'ort.webgpu.min.mjs').catch((e) => {
      ortPromise = undefined;
      throw e;
    });
  const ort = await ortPromise;
  ort.env.wasm.wasmPaths = runtime;
  ort.env.wasm.numThreads = globalThis.crossOriginIsolated
    ? Math.max(1, Math.min(4, globalThis.navigator?.hardwareConcurrency || 1))
    : 1;
  ort.env.wasm.proxy = false;
  const session = await ort.InferenceSession.create(new Uint8Array(weights), {
    executionProviders: backend === 'GPU' ? ['webgpu', 'wasm'] : ['wasm'],
    graphOptimizationLevel: 'all',
  });
  if (
    session.inputNames.length !== 1 ||
    session.inputNames[0] !== 'images' ||
    session.outputNames.length !== 1 ||
    session.outputNames[0] !== 'output'
  ) {
    await session.release();
    throw new Error('Unexpected YOLOX model contract');
  }
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    await session.release();
    throw new Error('Canvas unavailable');
  }
  const input = new Float32Array(size * size * 3);
  let closed = false;
  return {
    async detect(source, target) {
      if (closed) throw new Error('Detector closed');
      const width = source.width,
        height = source.height,
        g = geometry(width, height, size);
      ctx.fillStyle = 'rgb(114,114,114)';
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(source, 0, 0, g.width, g.height);
      packBGR(ctx.getImageData(0, 0, size, size).data, input, size);
      const tensor = new ort.Tensor('float32', input, [1, 3, size, size]);
      let outputs;
      try {
        outputs = await session.run({ images: tensor });
        const output = outputs.output;
        if (!output) throw new Error('Missing YOLOX output');
        return {
          detections: decodeYolox(
            output.data,
            output.dims,
            width,
            height,
            0.05,
            target,
            size,
          ),
        };
      } finally {
        tensor.dispose();
        for (const value of Object.values(outputs ?? {})) value.dispose();
      }
    },
    close() {
      if (closed) return;
      closed = true;
      void session.release().catch(() => {});
    },
  };
}
