import { visionAssetRoot, visionAppRoot } from '../lib/desktop';
import {
  loadInventory,
  photoAvailable,
  validBytes,
  cacheKey,
  MODEL_CACHE,
} from './offline-models';
import {
  photoModel,
  tinyModelId,
  semanticModelId,
  captionModelId,
  ocrLanguages,
  type PhotoModelId,
} from './photo-models.mjs';
import {
  normalizeEmbedding,
  semanticEngine,
  requiredSemanticModels,
  engineVersion,
  semanticClassification,
  semanticPrompts,
  needsOCR,
  physicalPhoto,
  type PhotoSemantics,
  type PhotoProfile,
  type SemanticEngine,
  type ReviewedExample,
} from './photo-semantics';
import type { Backend } from './runtime';
import type { PhotoTag } from './photo-catalog';
import { ramTags, packRamRGB } from './photo-ram';
// External SDKs are pinned, served locally, and loaded only when this tool runs.
// Type the precise consumed contract; the large runtime is not an app dependency.
type Tensor = {
  data: ArrayLike<number>;
  dims: readonly number[];
  dispose?: () => void;
};
type Tensors = Record<string, Tensor>;
type Model = ((inputs: unknown) => Promise<Tensors>) & {
  dispose(): Promise<void>;
  generate(inputs: object): Promise<Tensor>;
};
type Processor = ((image: unknown, prompts?: unknown) => Promise<Tensors>) & {
  construct_prompts(task: string): unknown;
  batch_decode(ids: Tensor, opts: object): string[];
  post_process_generation(
    text: string,
    task: string,
    size: unknown,
  ): Record<string, unknown>;
};
type Tokenizer = (texts: string[], options: object) => Tensors;
type Factory<T> = { from_pretrained(id: string, options?: object): Promise<T> };
type SDK = {
  env: {
    allowRemoteModels: boolean;
    allowLocalModels: boolean;
    localModelPath: string;
    useBrowserCache: boolean;
    backends: {
      onnx: { wasm: { wasmPaths: string; numThreads: number; proxy: boolean } };
    };
  };
  RawImage: { read(canvas: HTMLCanvasElement): Promise<{ size: unknown }> };
  AutoTokenizer: Factory<Tokenizer>;
  AutoProcessor: Factory<Processor>;
  CLIPModel: Factory<Model>;
  SiglipTextModel: Factory<Model>;
  SiglipVisionModel: Factory<Model>;
  Florence2ForConditionalGeneration: Factory<Model>;
};
let sdkPromise: Promise<SDK> | undefined;
async function sdk(root: string) {
  if (!sdkPromise)
    sdkPromise = import(
      /* @vite-ignore */ new URL(
        'photos/transformers/transformers.min.js',
        root,
      ).href
    )
      .then((m) => m as SDK)
      .catch((e) => {
        sdkPromise = undefined;
        throw e;
      });
  const api = await sdkPromise;
  api.env.allowRemoteModels = false;
  api.env.allowLocalModels = true;
  api.env.localModelPath = new URL('photos/models/', root).href;
  api.env.useBrowserCache = false;
  api.env.backends.onnx.wasm.wasmPaths = new URL(
    'photos/transformers/',
    root,
  ).href;
  api.env.backends.onnx.wasm.numThreads = globalThis.crossOriginIsolated
    ? Math.max(1, Math.min(4, navigator.hardwareConcurrency || 1))
    : 1;
  api.env.backends.onnx.wasm.proxy = false;
  return api;
}
const opts = (device: 'wasm' | 'webgpu', name?: string) => ({
  device,
  dtype: 'q8',
  local_files_only: true,
  ...(name ? { model_file_name: name } : {}),
});
function disposeTensors(tensors: Tensors | undefined) {
  for (const t of Object.values(tensors ?? {})) t?.dispose?.();
}
async function requireAssets(
  root: string,
  ids: readonly PhotoModelId[],
  signal: AbortSignal,
) {
  const inventory = await loadInventory(root, signal);
  for (const id of ids) {
    if (!photoAvailable(photoModel(id), inventory))
      throw Error(`${photoModel(id).label}: unavailable`);
  }
  return inventory;
}
function pool(
  output: Tensors,
  expected: number,
  key = 'pooler_output',
  dim = 768,
) {
  const t = output[key];
  if (
    !t ||
    t.dims.length !== 2 ||
    t.dims[0] !== expected ||
    t.dims[1] !== dim ||
    t.data.length !== expected * dim
  )
    throw Error('Unexpected embedding shape: ' + key);
  return Array.from({ length: expected }, (_, i) =>
    normalizeEmbedding(
      Array.from({ length: dim }, (_, j) => t.data[i * dim + j]!),
    ),
  );
}
async function withDevice<T>(
  backend: Backend,
  create: (device: 'wasm' | 'webgpu') => Promise<T>,
  signal: AbortSignal,
) {
  let last: unknown;
  for (const device of backend === 'auto'
    ? (['webgpu', 'wasm'] as const)
    : backend === 'GPU'
      ? (['webgpu'] as const)
      : (['wasm'] as const)) {
    signal.throwIfAborted();
    try {
      return await create(device);
    } catch (e) {
      last = e;
      signal.throwIfAborted();
    }
  }
  throw last ?? Error('No inference backend');
}
async function encodeTexts(
  model: Model,
  tokenizer: Tokenizer,
  texts: string[],
  signal: AbortSignal,
) {
  const results: number[][] = [];
  for (let i = 0; i < texts.length; i += 8) {
    signal.throwIfAborted();
    const chunk = texts.slice(i, i + 8),
      input = tokenizer(
        chunk.map((s) => s.toLowerCase()),
        { padding: 'max_length', max_length: 64, truncation: true },
      );
    let output: Tensors | undefined;
    try {
      output = await model(input);
      signal.throwIfAborted();
      results.push(...pool(output, chunk.length));
    } finally {
      disposeTensors(input);
      disposeTensors(output);
    }
  }
  return results;
}
async function openText(api: SDK, backend: Backend, signal: AbortSignal) {
  const tokenizer = await api.AutoTokenizer.from_pretrained(semanticModelId, {
    local_files_only: true,
  });
  const model = await withDevice(
    backend,
    (d) =>
      api.SiglipTextModel.from_pretrained(
        semanticModelId,
        opts(d, 'text_model'),
      ),
    signal,
  );
  if (signal.aborted) {
    await model.dispose();
    signal.throwIfAborted();
  }
  return { tokenizer, model };
}
// The published TinyCLIP export has a joint CLIP graph. Use a single dummy image
// for text encoding and a single short dummy text for image encoding; never repeat
// the entire taxonomy for every photo. Embeddings are read from projected outputs.
async function openTiny(api: SDK, backend: Backend, signal: AbortSignal) {
  const tokenizer = await api.AutoTokenizer.from_pretrained(tinyModelId, {
    local_files_only: true,
  });
  const processor = await api.AutoProcessor.from_pretrained(tinyModelId, {
    local_files_only: true,
  });
  return withDevice(
    backend,
    async (device) => {
      const model = await api.CLIPModel.from_pretrained(
        tinyModelId,
        opts(device),
      );
      const dummy = document.createElement('canvas');
      dummy.width = dummy.height = 224;
      const actualBackend: 'CPU' | 'GPU' = device === 'webgpu' ? 'GPU' : 'CPU';
      async function infer(
        canvas: HTMLCanvasElement,
        texts: string[],
        key: 'text_embeds' | 'image_embeds',
      ) {
        signal.throwIfAborted();
        let input: Tensors | undefined,
          token: Tensors | undefined,
          output: Tensors | undefined;
        try {
          input = await processor(await api.RawImage.read(canvas));
          token = tokenizer(texts, { padding: true, truncation: true });
          output = await model({ ...input, ...token });
          signal.throwIfAborted();
          return pool(
            output,
            key === 'text_embeds' ? texts.length : 1,
            key,
            512,
          );
        } finally {
          disposeTensors(input);
          disposeTensors(token);
          disposeTensors(output);
        }
      }
      const close = async () => {
        dummy.width = dummy.height = 1;
        await model.dispose();
      };
      // Initialization alone does not prove that the chosen provider supports the
      // quantized graph. Exercise a real forward pass before committing to it.
      try {
        await infer(dummy, ['photo', 'screenshot'], 'text_embeds');
      } catch (e) {
        await close();
        throw e;
      }
      return {
        backend: actualBackend,
        async texts(texts: string[]) {
          const out: number[][] = [];
          for (let i = 0; i < texts.length; i += 8)
            out.push(
              ...(await infer(dummy, texts.slice(i, i + 8), 'text_embeds')),
            );
          return out;
        },
        async image(canvas: HTMLCanvasElement) {
          return (await infer(canvas, ['photo'], 'image_embeds'))[0]!;
        },
        close,
      };
    },
    signal,
  );
}
export async function embedPhotoQuery(
  query: string,
  backend: Backend,
  signal: AbortSignal,
  engine: SemanticEngine = 'tiny',
) {
  if (!query.trim()) throw Error('Empty search query');
  const root = visionAssetRoot();
  await requireAssets(root, [engine === 'tiny' ? 'tiny' : 'semantic'], signal);
  const api = await sdk(root);
  if (engine === 'tiny') {
    const tiny = await openTiny(api, backend, signal);
    try {
      return (await tiny.texts([query.trim()]))[0]!;
    } finally {
      await tiny.close();
    }
  }
  const text = await openText(api, backend, signal);
  try {
    return (
      await encodeTexts(text.model, text.tokenizer, [query.trim()], signal)
    )[0]!;
  } finally {
    await text.model.dispose();
  }
}
export type SemanticOptions = {
  profile: PhotoProfile;
  engine?: SemanticEngine;
  backend: Backend;
  ocrLanguages?: string[];
  ram?: boolean;
  examples?: readonly ReviewedExample[];
};
type OCRWorker = {
  recognize(
    canvas: HTMLCanvasElement,
  ): Promise<{ data: { text: string; confidence: number } }>;
  terminate(): Promise<void>;
  setParameters(p: object): Promise<unknown>;
};
type OCRSDK = {
  createWorker(
    languages: string[],
    oem: number,
    opts: object,
  ): Promise<OCRWorker>;
};
let ocrSDKPromise: Promise<OCRSDK> | undefined;
async function ocrSDK(root: string) {
  if (!ocrSDKPromise)
    ocrSDKPromise = new Promise<OCRSDK>((resolve, reject) => {
      const script = document.createElement('script');
      script.crossOrigin = 'anonymous';
      script.src = new URL('photos/ocr/tesseract.min.js', root).href;
      script.onload = () => {
        const instance = (window as Window & { Tesseract?: OCRSDK }).Tesseract;
        script.remove();
        if (instance) resolve(instance);
        else reject(Error('OCR SDK unavailable'));
      };
      script.onerror = () => {
        script.remove();
        reject(Error('OCR SDK unavailable'));
      };
      document.head.append(script);
    }).catch((e) => {
      ocrSDKPromise = undefined;
      throw e;
    });
  return ocrSDKPromise;
}
async function openOCR(root: string, languages: string[], signal: AbortSignal) {
  const api = await ocrSDK(root);
  signal.throwIfAborted();
  const worker = await api.createWorker(languages, 1, {
    workerPath: new URL(
      'vision-assets/photos/ocr/worker.min.js',
      visionAppRoot(),
    ).href,
    corePath: new URL('photos/ocr/core/', root).href,
    langPath: new URL('photos/ocr/lang/', root).href,
    workerBlobURL: false,
    cacheMethod: 'none',
    gzip: true,
    legacyCore: false,
    legacyLang: false,
  });
  try {
    signal.throwIfAborted();
    await worker.setParameters({ tessedit_pageseg_mode: '11' });
    return worker;
  } catch (e) {
    await worker.terminate();
    throw e;
  }
}
type OrtTensor = { data: ArrayLike<number>; dims: number[]; dispose(): void };
type OrtSession = {
  inputNames: string[];
  outputNames: string[];
  run(inputs: Record<string, OrtTensor>): Promise<Record<string, OrtTensor>>;
  release(): Promise<void>;
};
type Ort = {
  env: { wasm: { wasmPaths: string; numThreads: number; proxy: boolean } };
  Tensor: new (type: string, data: Float32Array, dims: number[]) => OrtTensor;
  InferenceSession: {
    create(bytes: Uint8Array, opts: object): Promise<OrtSession>;
  };
};
async function openRam(root: string, backend: Backend, signal: AbortSignal) {
  const inventory = await requireAssets(root, ['ram'], signal);
  const runtime = new URL('yolox/', root).href;
  const ort = (await import(
    /* @vite-ignore */ runtime + 'ort.webgpu.min.mjs'
  )) as Ort;
  ort.env.wasm.wasmPaths = runtime;
  ort.env.wasm.numThreads = globalThis.crossOriginIsolated
    ? Math.max(1, Math.min(4, navigator.hardwareConcurrency || 1))
    : 1;
  ort.env.wasm.proxy = false;
  async function bytes(path: string) {
    const e = inventory[path];
    if (!e) throw Error('Missing RAM++ asset');
    let cached: Response | undefined;
    try {
      cached = await (
        await caches.open(MODEL_CACHE)
      ).match(cacheKey(root, path, e));
    } catch {}
    const r = cached ?? (await fetch(new URL(path, root), { signal }));
    if (!r.ok) throw Error(`RAM++ HTTP ${r.status}`);
    const b = await r.arrayBuffer();
    if (!(await validBytes(b, e))) throw Error('RAM++ integrity check failed');
    return b;
  }
  const labels = new TextDecoder()
      .decode(await bytes('photos/ram/ram_tag_list.txt'))
      .trim()
      .split(/\r?\n/),
    thresholds = new TextDecoder()
      .decode(await bytes('photos/ram/ram_tag_list_threshold.txt'))
      .trim()
      .split(/\s+/)
      .map(Number);
  if (labels.length !== 4585 || thresholds.length !== 4585)
    throw Error('RAM++ vocabulary mismatch');
  const weights = new Uint8Array(await bytes('photos/ram/ram_plus_int8.onnx'));
  signal.throwIfAborted();
  const session = await withDevice(
    backend,
    (d) =>
      ort.InferenceSession.create(weights, {
        executionProviders: d === 'webgpu' ? ['webgpu', 'wasm'] : ['wasm'],
        graphOptimizationLevel: 'all',
      }),
    signal,
  );
  if (
    signal.aborted ||
    session.inputNames.length !== 1 ||
    session.outputNames.length !== 1
  ) {
    await session.release();
    signal.throwIfAborted();
    throw Error('RAM++ graph contract mismatch');
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 384;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    await session.release();
    throw Error('Canvas unavailable');
  }
  const input = new Float32Array(384 * 384 * 3);
  return {
    async tags(image: HTMLCanvasElement) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, 384, 384);
      ctx.drawImage(image, 0, 0, 384, 384);
      packRamRGB(ctx.getImageData(0, 0, 384, 384).data, input);
      const tensor = new ort.Tensor('float32', input, [1, 3, 384, 384]);
      let result: Record<string, OrtTensor> | undefined;
      try {
        result = await session.run({ [session.inputNames[0]!]: tensor });
        signal.throwIfAborted();
        const t = result[session.outputNames[0]!];
        if (!t || t.dims.length !== 2 || t.dims[0] !== 1 || t.dims[1] !== 4585)
          throw Error('RAM++ output shape mismatch');
        return ramTags(t.data, labels, thresholds);
      } finally {
        tensor.dispose();
        for (const t of Object.values(result ?? {})) t.dispose();
      }
    },
    async close() {
      canvas.width = canvas.height = 1;
      await session.release();
    },
  };
}
export async function openSemanticAnalyzer(
  options: SemanticOptions,
  signal: AbortSignal,
) {
  const root = visionAssetRoot(),
    languages = [
      ...new Set(options.ocrLanguages?.length ? options.ocrLanguages : ['eng']),
    ];
  if (languages.some((l) => !ocrLanguages.includes(l)))
    throw Error('Unsupported OCR language');
  const engine = semanticEngine(options.profile, options.engine);
  const ids = requiredSemanticModels(options.profile, !!options.ram, engine);
  const inventory = await requireAssets(root, ids, signal);
  const ocrReady = photoAvailable(photoModel('ocr'), inventory);
  const api = await sdk(root);
  let tiny: Awaited<ReturnType<typeof openTiny>> | undefined;
  let vision: Model | undefined,
    caption: Model | undefined,
    captionProcessor: Processor | undefined,
    ocr: OCRWorker | undefined,
    ram: Awaited<ReturnType<typeof openRam>> | undefined,
    closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    signal.removeEventListener('abort', abort);
    await Promise.allSettled([
      tiny?.close(),
      vision?.dispose(),
      caption?.dispose(),
      ocr?.terminate(),
      ram?.close(),
    ]);
  };
  const abort = () => {
    void ocr?.terminate().catch(() => {});
  };
  signal.addEventListener('abort', abort, { once: true });
  try {
    let vectors: number[][];
    let processor: Processor | undefined;
    let actualBackend: 'CPU' | 'GPU' = 'CPU';
    if (engine === 'tiny') {
      tiny = await openTiny(api, options.backend, signal);
      actualBackend = tiny.backend;
      vectors = await tiny.texts(semanticPrompts);
    } else {
      const text = await openText(api, options.backend, signal);
      try {
        vectors = await encodeTexts(
          text.model,
          text.tokenizer,
          semanticPrompts,
          signal,
        );
      } finally {
        await text.model.dispose();
      }
      processor = await api.AutoProcessor.from_pretrained(semanticModelId, {
        local_files_only: true,
      });
      vision = await withDevice(
        options.backend,
        async (d) => {
          const m = await api.SiglipVisionModel.from_pretrained(
            semanticModelId,
            opts(d, 'vision_model'),
          );
          actualBackend = d === 'webgpu' ? 'GPU' : 'CPU';
          return m;
        },
        signal,
      );
    }
    const prompts = new Map(semanticPrompts.map((p, i) => [p, vectors[i]!]));
    signal.throwIfAborted();
    async function analyze(canvas: HTMLCanvasElement): Promise<{
      semantic: PhotoSemantics;
      tags: PhotoTag[];
      backend: 'CPU' | 'GPU';
    }> {
      if (closed || (!vision && !tiny)) throw Error('Semantic analyzer closed');
      signal.throwIfAborted();
      let embedding: number[];
      if (tiny) {
        embedding = await tiny.image(canvas);
      } else {
        let input: Tensors | undefined, output: Tensors | undefined;
        try {
          input = await processor!(await api.RawImage.read(canvas));
          output = await vision!(input);
          signal.throwIfAborted();
          embedding = pool(output, 1)[0]!;
        } finally {
          disposeTensors(input);
          disposeTensors(output);
        }
      }
      const semantic = semanticClassification(
        embedding,
        prompts,
        options.examples,
        engineVersion(engine),
      );
      const tags: PhotoTag[] = [];
      if (ocrReady && needsOCR(semantic.kind, options.profile)) {
        try {
          ocr ??= await openOCR(root, languages, signal);
          const { data } = await ocr.recognize(canvas);
          signal.throwIfAborted();
          if (Number.isFinite(data.confidence) && typeof data.text === 'string')
            semantic.ocr = {
              text: data.text.trim(),
              confidence: data.confidence,
              languages,
            };
        } catch (e) {
          signal.throwIfAborted();
          semantic.warnings.push(`OCR: ${String(e)}`);
          if (ocr) {
            await ocr.terminate().catch(() => {});
            ocr = undefined;
          }
        }
      }
      if (options.profile === 'deep') {
        try {
          const image = await api.RawImage.read(canvas);
          captionProcessor ??= await api.AutoProcessor.from_pretrained(
            captionModelId,
            { local_files_only: true },
          );
          caption ??= await withDevice(
            options.backend,
            (d) =>
              api.Florence2ForConditionalGeneration.from_pretrained(
                captionModelId,
                opts(d),
              ),
            signal,
          );
          signal.throwIfAborted();
          const task = '<MORE_DETAILED_CAPTION>';
          let inps: Tensors | undefined, ids: Tensor | undefined;
          try {
            inps = await captionProcessor(
              image,
              captionProcessor.construct_prompts(task),
            );
            ids = await caption.generate({
              ...inps,
              max_new_tokens: 100,
              do_sample: false,
            });
            signal.throwIfAborted();
            const text = captionProcessor.batch_decode(ids, {
              skip_special_tokens: false,
            })[0];
            if (!text) throw Error('Empty caption');
            const result = captionProcessor.post_process_generation(
              text,
              task,
              image.size,
            )[task];
            if (typeof result !== 'string' || !result.trim())
              throw Error('Invalid caption');
            semantic.caption = result.trim();
          } finally {
            disposeTensors(inps);
            ids?.dispose?.();
          }
        } catch (e) {
          signal.throwIfAborted();
          semantic.warnings.push(`Florence-2: ${String(e)}`);
        }
      }
      if (
        options.ram &&
        options.profile !== 'fast' &&
        physicalPhoto(semantic.kind)
      ) {
        try {
          ram ??= await openRam(root, options.backend, signal);
          tags.push(...(await ram.tags(canvas)));
        } catch (e) {
          signal.throwIfAborted();
          semantic.warnings.push(`RAM++: ${String(e)}`);
        }
      }
      signal.throwIfAborted();
      return { semantic, tags, backend: actualBackend };
    }
    return { analyze, close };
  } catch (e) {
    await close();
    throw e;
  }
}
