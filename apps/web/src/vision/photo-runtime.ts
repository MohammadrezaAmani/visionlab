import { LocalDetector, type Backend, type DetectorModel } from './runtime';
import { takeDetector, parkDetector } from './detector-cache';
import { fitDimensions, type Box } from './model';
import { visionAssetRoot } from '../lib/desktop';
import { photoAvailable, loadInventory } from './offline-models';
import { photoModel } from './photo-models.mjs';
import { differenceHash, photoMetadata } from './photo-metadata';
import { openSemanticAnalyzer } from './photo-semantic-runtime';
import {
  physicalPhoto,
  semanticTags,
  type PhotoProfile,
  type SemanticEngine,
  type ReviewedExample,
} from './photo-semantics';
import {
  FaceGroups,
  photoTags,
  type CompletePhoto,
  type PhotoEntry,
  type PhotoFace,
  type PhotoTag,
} from './photo-catalog';
type Classifier = {
  classify(canvas: HTMLCanvasElement): {
    classifications: {
      categories: {
        categoryName?: string;
        displayName?: string;
        score: number;
      }[];
    }[];
  };
  close(): void;
};
type MediaSDK = {
  FilesetResolver: { forVisionTasks(path: string): Promise<unknown> };
  ImageClassifier: {
    createFromOptions(fileset: unknown, options: object): Promise<Classifier>;
  };
};
type FaceNet = {
  loadFromUri(path: string): Promise<void>;
  dispose(): void;
  isLoaded: boolean;
};
type FacePrediction = {
  detection: { box: Box; score: number };
  descriptor: Float32Array;
};
type FaceSDK = {
  tf: {
    ready(): Promise<void>;
    setBackend(backend: string): Promise<boolean>;
    getBackend(): string;
  };
  nets: {
    tinyFaceDetector: FaceNet;
    faceLandmark68Net: FaceNet;
    faceRecognitionNet: FaceNet;
  };
  TinyFaceDetectorOptions: new (options: object) => unknown;
  detectAllFaces(
    canvas: HTMLCanvasElement,
    options: unknown,
  ): {
    withFaceLandmarks(tiny?: boolean): {
      withFaceDescriptors(): Promise<FacePrediction[]>;
    };
  };
};
let faceLease = false;
async function openFace(root: string, backend: Backend, signal: AbortSignal) {
  if (faceLease) throw new Error('Face model is still in use');
  faceLease = true;
  let api: FaceSDK | undefined;
  const close = () => {
    if (api)
      for (const net of [
        api.nets.tinyFaceDetector,
        api.nets.faceLandmark68Net,
        api.nets.faceRecognitionNet,
      ])
        if (net.isLoaded)
          try {
            net.dispose();
          } catch {
            /* cleanup continues */
          }
    faceLease = false;
  };
  try {
    api = (await import(
      /* @vite-ignore */ new URL('photos/face/face-api.esm.js', root).href
    )) as FaceSDK;
    signal.throwIfAborted();
    const choices =
      backend === 'auto'
        ? ['webgl', 'cpu']
        : backend === 'GPU'
          ? ['webgl']
          : ['cpu'];
    let ready = false;
    for (const choice of choices) {
      try {
        if (await api.tf.setBackend(choice)) {
          await api.tf.ready();
          ready = true;
          break;
        }
      } catch (e) {
        if (backend !== 'auto') throw e;
      }
    }
    if (!ready) throw new Error('Face model backend unavailable');
    const uri = new URL('photos/face/model/', root).href.replace(/\/$/, '');
    for (const net of [
      api.nets.tinyFaceDetector,
      api.nets.faceLandmark68Net,
      api.nets.faceRecognitionNet,
    ]) {
      signal.throwIfAborted();
      await net.loadFromUri(uri);
    }
    signal.throwIfAborted();
    return { api, close };
  } catch (e) {
    close();
    throw e;
  }
}
async function openClassifier(
  root: string,
  backend: Backend,
  signal: AbortSignal,
) {
  const sdk = (await import(
      /* @vite-ignore */ new URL('vision_bundle.mjs', root).href
    )) as MediaSDK,
    fileset = await sdk.FilesetResolver.forVisionTasks(root + 'wasm');
  let failure: unknown;
  for (const delegate of backend === 'auto' ? ['GPU', 'CPU'] : [backend]) {
    signal.throwIfAborted();
    try {
      const model = await sdk.ImageClassifier.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: new URL('photos/efficientnet-lite0.tflite', root)
            .href,
          delegate,
        },
        runningMode: 'IMAGE',
        maxResults: -1,
        scoreThreshold: 0.05,
        canvas: document.createElement('canvas'),
      });
      if (signal.aborted) {
        model.close();
        signal.throwIfAborted();
      }
      return model;
    } catch (e) {
      failure = e;
    }
  }
  throw failure ?? new Error('Image classifier unavailable');
}
async function decode(file: File) {
  try {
    return await createImageBitmap(file);
  } catch {
    const uri = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = uri;
      await image.decode();
      return image;
    } finally {
      URL.revokeObjectURL(uri);
    }
  }
}
function normalizedFace(box: Box, w: number, h: number): Box | null {
  if (
    ![box.x, box.y, box.width, box.height].every(Number.isFinite) ||
    box.width <= 0 ||
    box.height <= 0
  )
    return null;
  const x = Math.max(0, box.x) / w,
    y = Math.max(0, box.y) / h,
    right = Math.min(w, box.x + box.width) / w,
    bottom = Math.min(h, box.y + box.height) / h;
  return right > x && bottom > y
    ? { x, y, width: right - x, height: bottom - y }
    : null;
}
export type PhotoOptions = {
  model: DetectorModel;
  backend: Backend;
  confidence: number;
  classificationConfidence: number;
  edge: number;
  classification: boolean;
  faces: boolean;
  profile?: PhotoProfile;
  semanticEngine?: SemanticEngine;
  ocrLanguages?: string[];
  ram?: boolean;
};
/** Each scan owns its inference sessions and one reusable canvas. Only the
 * folder entries and result metadata remain in the UI; no upload or original writes. */
export async function openPhotoAnalyzer(
  options: PhotoOptions,
  signal: AbortSignal,
  examples: readonly ReviewedExample[] = [],
) {
  const root = visionAssetRoot(),
    inventory = await loadInventory(root, signal);
  for (const id of ['classification', 'faces'] as const)
    if (
      (id === 'faces' || !options.profile || options.profile === 'legacy') &&
      options[id] &&
      !photoAvailable(photoModel(id), inventory)
    )
      throw new Error(`${photoModel(id).label}: unavailable`);
  const useSemantic = !!options.profile && options.profile !== 'legacy';
  let detector: LocalDetector | undefined;
  const groups = new FaceGroups(),
    canvas = document.createElement('canvas'),
    hashCanvas = document.createElement('canvas');
  hashCanvas.width = 9;
  hashCanvas.height = 8;
  let semanticAnalyzer:
    Awaited<ReturnType<typeof openSemanticAnalyzer>> | undefined;
  let classifier: Classifier | undefined,
    face: Awaited<ReturnType<typeof openFace>> | undefined,
    closed = false,
    healthy = true;
  const abort = () => {
    healthy = false;
    detector?.close();
  };
  signal.addEventListener('abort', abort, { once: true });
  const close = async () => {
    if (closed) return;
    closed = true;
    await semanticAnalyzer?.close();
    signal.removeEventListener('abort', abort);
    groups.clear();
    try {
      classifier?.close();
    } finally {
      try {
        face?.close();
      } finally {
        canvas.width = canvas.height = hashCanvas.width = hashCanvas.height = 1;
        if (detector) {
          if (healthy && !signal.aborted) parkDetector(detector);
          else detector.close();
        }
      }
    }
  };
  async function ensureDetector() {
    if (detector) return detector;
    const cached = takeDetector(options.backend, options.model);
    detector = cached ?? new LocalDetector();
    if (!cached)
      try {
        await detector.open(options.backend, options.model);
      } catch (e) {
        detector.close();
        detector = undefined;
        throw e;
      }
    return detector;
  }
  try {
    signal.throwIfAborted();
    if (useSemantic) {
      semanticAnalyzer = await openSemanticAnalyzer(
        {
          profile: options.profile!,
          engine: options.semanticEngine,
          backend: options.backend,
          ocrLanguages: options.ocrLanguages,
          ram: options.ram,
          examples,
        },
        signal,
      );
    } else {
      await ensureDetector();
      if (options.classification)
        classifier = await openClassifier(root, options.backend, signal);
    }
    if (options.faces) face = await openFace(root, options.backend, signal);
    signal.throwIfAborted();
  } catch (e) {
    healthy = false;
    await close();
    throw e;
  }
  async function analyze(entry: PhotoEntry): Promise<CompletePhoto> {
    if (closed) throw new Error('Photo analyzer closed');
    signal.throwIfAborted();
    const im = await decode(entry.file);
    const start = performance.now();
    try {
      signal.throwIfAborted();
      const width = im instanceof HTMLImageElement ? im.naturalWidth : im.width,
        height = im instanceof HTMLImageElement ? im.naturalHeight : im.height,
        size = fitDimensions(width, height, options.edge);
      if (canvas.width !== size.width) canvas.width = size.width;
      if (canvas.height !== size.height) canvas.height = size.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(im, 0, 0, canvas.width, canvas.height);
      const semanticResult = await semanticAnalyzer?.analyze(canvas);
      let actualBackend: 'CPU' | 'GPU' = semanticResult?.backend ?? 'CPU';
      const tags: PhotoTag[] = [];
      if (
        !semanticResult ||
        (physicalPhoto(semanticResult.semantic.kind) &&
          options.profile !== 'fast')
      ) {
        try {
          const result = await (await ensureDetector()).detect(canvas);
          if (!semanticResult) actualBackend = result.backend;
          tags.push(
            ...result.detections.map(
              (d) =>
                ({ label: d.label, score: d.score, source: 'object' }) as const,
            ),
          );
        } catch (e) {
          healthy = false;
          if (!semanticResult) throw e;
          semanticResult.semantic.warnings.push(`Detection: ${String(e)}`);
        }
      }
      signal.throwIfAborted();
      if (classifier) {
        for (const classification of classifier.classify(canvas)
          .classifications)
          for (const c of classification.categories) {
            const label = (c.displayName || c.categoryName || '')
              .split(',')[0]
              ?.trim();
            if (label)
              tags.push({ label, score: c.score, source: 'classification' });
          }
      }
      signal.throwIfAborted();
      let faces: PhotoFace[] = [];
      if (
        face &&
        (!semanticResult || physicalPhoto(semanticResult.semantic.kind))
      ) {
        const predictions = await face.api
          .detectAllFaces(
            canvas,
            new face.api.TinyFaceDetectorOptions({
              inputSize: 512,
              scoreThreshold: 0.5,
            }),
          )
          .withFaceLandmarks()
          .withFaceDescriptors();
        try {
          signal.throwIfAborted();
          const valid = predictions.flatMap((p) => {
            const box = normalizedFace(
              p.detection.box,
              canvas.width,
              canvas.height,
            );
            return box &&
              Number.isFinite(p.detection.score) &&
              p.detection.score >= 0.5 &&
              p.detection.score <= 1
              ? [{ box, score: p.detection.score, vector: p.descriptor }]
              : [];
          });
          const ids = groups.assign(
            entry.path,
            valid.map((p) => p.vector),
          );
          faces = valid.map((p, i) => ({
            id: `face-${i + 1}`,
            box: p.box,
            score: p.score,
            group: ids[i] ?? null,
          }));
        } finally {
          for (const p of predictions) p.descriptor.fill(0);
        }
      }
      const hashContext = hashCanvas.getContext('2d', {
        willReadFrequently: true,
      });
      let visualHash: string | undefined;
      if (hashContext) {
        hashContext.fillStyle = '#fff';
        hashContext.fillRect(0, 0, 9, 8);
        hashContext.drawImage(im, 0, 0, 9, 8);
        visualHash = differenceHash(hashContext.getImageData(0, 0, 9, 8).data);
      }
      const metadata = await photoMetadata(entry.file);
      signal.throwIfAborted();
      return {
        visualHash,
        metadata,
        path: entry.path,
        bytes: entry.file.size,
        modified: entry.file.lastModified,
        status: 'complete',
        width,
        height,
        tags: semanticResult
          ? semanticTags(semanticResult.semantic, [
              ...semanticResult.tags,
              ...photoTags(
                tags,
                options.confidence,
                options.classificationConfidence,
              ),
            ])
          : photoTags(
              tags,
              options.confidence,
              options.classificationConfidence,
            ),
        ...(semanticResult ? { semantic: semanticResult.semantic } : {}),
        faces,
        model: options.model,
        backend: actualBackend,
        inferenceMs: performance.now() - start,
      };
    } finally {
      if ('close' in im) im.close();
    }
  }
  return { analyze, close };
}
