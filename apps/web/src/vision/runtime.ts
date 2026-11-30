import {
  normalizeDetections,
  type FrameResult,
  type RawDetection,
} from './model';
export type Backend = 'auto' | 'CPU' | 'GPU';
import { loadInventory } from './offline-models';
import {
  detectorSpec,
  installedModelIds,
  type DetectorModel,
  type ModelSpec,
} from './model-registry.mjs';
export type { DetectorModel } from './model-registry.mjs';
type Detector = {
  detect: (
    source: HTMLCanvasElement,
    target?: string,
  ) => { detections: RawDetection[] } | Promise<{ detections: RawDetection[] }>;
  close: () => void;
};
type SDK = {
  FilesetResolver: { forVisionTasks: (path: string) => Promise<unknown> };
  ObjectDetector: {
    createFromOptions: (fileset: unknown, options: object) => Promise<Detector>;
  };
};
type WorkerReply = {
  id: number;
  backend?: 'CPU' | 'GPU';
  raw?: RawDetection[];
  inferenceMs?: number;
  error?: string;
};
import { visionAssetRoot as assetRoot, visionAppRoot } from '../lib/desktop';
/** A small inventory only; model bytes and runtimes are never loaded here. */
export async function installedDetectors(
  signal: AbortSignal,
): Promise<DetectorModel[]> {
  return installedModelIds(await loadInventory(assetRoot(), signal));
}
let sdkPromise: Promise<SDK> | undefined;
function loadSDK() {
  if (!sdkPromise) {
    const url = assetRoot() + 'vision_bundle.mjs';
    sdkPromise = (import(/* @vite-ignore */ url) as Promise<SDK>).catch((e) => {
      sdkPromise = undefined;
      throw e;
    });
  }
  return sdkPromise;
}
function cancelled() {
  return new DOMException('Cancelled', 'AbortError');
}
class WorkerSession {
  private worker: Worker;
  private serial = 0;
  private pending = new Map<
    number,
    {
      resolve: (r: WorkerReply) => void;
      reject: (e: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  private closed = false;
  constructor() {
    this.worker = new Worker(new URL('vision-worker.js', visionAppRoot()));
    this.worker.onmessage = ({ data }: { data: WorkerReply }) => {
      const p = this.pending.get(data.id);
      if (!p) return;
      clearTimeout(p.timer);
      this.pending.delete(data.id);
      if (data.error) p.reject(new Error(data.error));
      else p.resolve(data);
    };
    this.worker.onerror = (e) =>
      this.close(new Error(e.message || 'Worker execution failed'));
    this.worker.onmessageerror = () =>
      this.close(new Error('Worker message could not be decoded'));
  }
  request(
    data: Record<string, unknown>,
    transfer: Transferable[] = [],
    timeout = 600000,
  ): Promise<WorkerReply> {
    if (this.closed) return Promise.reject(cancelled());
    return new Promise((resolve, reject) => {
      const id = ++this.serial,
        timer = setTimeout(() => {
          this.close(new Error('Vision worker timed out'));
        }, timeout);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.worker.postMessage({ id, ...data }, transfer);
      } catch (e) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(e instanceof Error ? e : new Error(String(e)));
      }
    });
  }
  close(error: Error = cancelled()) {
    if (this.closed) return;
    this.closed = true;
    this.worker.terminate();
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(error);
    }
    this.pending.clear();
  }
}
/** One graph per session; worker is preferred, with an actual DOM-compatible fallback. */
export class LocalDetector {
  private detector: Detector | undefined;
  private worker: WorkerSession | undefined;
  private closed = false;
  private preference: Backend = 'auto';
  private detecting = false;
  get requestedBackend() {
    return this.preference;
  }
  get reusable() {
    return !this.closed && !this.detecting && !!(this.worker || this.detector);
  }
  model: DetectorModel = 'lite0';
  backend: 'CPU' | 'GPU' = 'CPU';
  execution: 'worker' | 'main' = 'main';
  async open(preference: Backend, model: DetectorModel = 'lite0') {
    this.preference = preference;
    this.model = model;
    if (
      typeof Worker !== 'undefined' &&
      typeof OffscreenCanvas !== 'undefined' &&
      typeof createImageBitmap === 'function'
    ) {
      try {
        const worker = new WorkerSession();
        this.worker = worker;
        const reply = await worker.request({
          type: 'open',
          preference,
          model: detectorSpec(model),
          assetRoot: assetRoot(),
        });
        if (this.closed) throw cancelled();
        if (!reply.backend) throw new Error('Worker did not return a backend');
        this.backend = reply.backend;
        this.execution = 'worker';
        return;
      } catch (e) {
        this.worker?.close();
        this.worker = undefined;
        if (this.closed) throw e;
      }
    }
    await this.openMain();
  }
  private async openMain(preference: Backend = this.preference) {
    const root = assetRoot();
    if (this.closed) throw cancelled();
    const spec = detectorSpec(this.model),
      sdk = spec.family === 'yolox' ? undefined : await loadSDK(),
      fileset = sdk
        ? await sdk.FilesetResolver.forVisionTasks(root + 'wasm')
        : undefined;
    const choices: ('CPU' | 'GPU')[] =
      preference === 'auto' ? ['GPU', 'CPU'] : [preference];
    let failure: unknown;
    for (const backend of choices) {
      if (this.closed) throw cancelled();
      try {
        const detector =
          spec.family === 'yolox'
            ? await (
                (await import(
                  /* @vite-ignore */ new URL(
                    'yolox-runtime.mjs',
                    visionAppRoot(),
                  ).href
                )) as {
                  createYolox: (
                    root: string,
                    backend: 'CPU' | 'GPU',
                    canvas: HTMLCanvasElement,
                    spec: Extract<ModelSpec, { family: 'yolox' }>,
                  ) => Promise<Detector>;
                }
              ).createYolox(
                root,
                backend,
                document.createElement('canvas'),
                spec,
              )
            : await sdk!.ObjectDetector.createFromOptions(fileset, {
                baseOptions: {
                  modelAssetPath:
                    root +
                    (spec.family === 'mediapipe' ? spec.files[backend] : ''),
                  delegate: backend,
                },
                canvas: document.createElement('canvas'),
                runningMode: 'IMAGE',
                scoreThreshold: 0.05,
                maxResults: -1,
              });
        if (this.closed) {
          detector.close();
          throw cancelled();
        }
        this.detector = detector;
        this.backend = backend;
        this.execution = 'main';
        return;
      } catch (e) {
        failure = e;
      }
    }
    throw failure ?? new Error('Model initialization failed');
  }
  async detect(
    canvas: HTMLCanvasElement,
    target?: string,
  ): Promise<FrameResult> {
    if (this.detecting) throw new Error('Detector is already processing');
    this.detecting = true;
    try {
      return await this.runDetection(canvas, target);
    } finally {
      this.detecting = false;
    }
  }
  private async runDetection(
    canvas: HTMLCanvasElement,
    target?: string,
  ): Promise<FrameResult> {
    if (this.closed) throw cancelled();
    const width = canvas.width,
      height = canvas.height;
    if (this.worker) {
      let bitmap: ImageBitmap | undefined;
      try {
        bitmap = await createImageBitmap(canvas);
        if (this.closed) throw cancelled();
        const request = this.worker.request(
          { type: 'detect', bitmap, target },
          [bitmap],
          30000,
        );
        const reply = await request;
        if (!reply.raw || reply.inferenceMs === undefined || !reply.backend)
          throw new Error('Invalid detector response');
        return {
          width,
          height,
          detections: normalizeDetections(reply.raw, width, height),
          inferenceMs: reply.inferenceMs,
          backend: reply.backend,
          execution: 'worker',
        };
      } catch (e) {
        this.worker?.close();
        this.worker = undefined;
        if (this.closed) throw e;
        await this.openMain(
          this.preference === 'auto' && this.backend === 'GPU'
            ? 'CPU'
            : this.preference,
        );
      } finally {
        try {
          bitmap?.close();
        } catch {
          /* transferred */
        }
      }
    }
    if (!this.detector || this.closed) throw new Error('Detector is not ready');
    let start = performance.now(),
      raw: { detections: RawDetection[] };
    try {
      raw = await (detectorSpec(this.model).targetScores
        ? this.detector.detect(canvas, target)
        : this.detector.detect(canvas));
    } catch (e) {
      if (this.preference !== 'auto' || this.backend !== 'GPU' || this.closed)
        throw e;
      this.detector.close();
      this.detector = undefined;
      await this.openMain('CPU');
      if (!this.detector || this.closed) throw cancelled();
      start = performance.now();
      raw = await (detectorSpec(this.model).targetScores
        ? (this.detector as Detector).detect(canvas, target)
        : (this.detector as Detector).detect(canvas));
    }
    return {
      width,
      height,
      detections: normalizeDetections(raw.detections, width, height),
      inferenceMs: performance.now() - start,
      backend: this.backend,
      execution: 'main',
    };
  }
  close() {
    this.closed = true;
    this.worker?.close();
    this.worker = undefined;
    this.detector?.close();
    this.detector = undefined;
  }
}
