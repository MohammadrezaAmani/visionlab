/* Dedicated classic worker: MediaPipe 0.10.x can load its WASM glue with importScripts. */
const defaultRoot = new URL('vision-assets/', self.location.href).href;
let root = defaultRoot;
let detector, backend, model;
self.onmessage = async ({ data }) => {
  const { id, type, bitmap } = data;
  try {
    if (type === 'open') {
      if (!data.model || !['yolox', 'mediapipe'].includes(data.model.family))
        throw new Error('Invalid detector model');
      root = data.assetRoot ? new URL(data.assetRoot).href : defaultRoot;
      model = data.model;
      const sdk =
        model.family === 'yolox'
          ? null
          : await import(root + 'vision_bundle.mjs');
      const fileset = sdk
        ? await sdk.FilesetResolver.forVisionTasks(root + 'wasm')
        : null;
      const choices =
        data.preference === 'auto' ? ['GPU', 'CPU'] : [data.preference];
      let failure;
      for (const candidate of choices) {
        try {
          detector =
            model.family === 'yolox'
              ? await (
                  await import('./yolox-runtime.mjs')
                ).createYolox(root, candidate, new OffscreenCanvas(1, 1), model)
              : await sdk.ObjectDetector.createFromOptions(fileset, {
                  baseOptions: {
                    modelAssetPath: root + model.files[candidate],
                    delegate: candidate,
                  },
                  canvas: new OffscreenCanvas(1, 1),
                  runningMode: 'IMAGE',
                  scoreThreshold: 0.05,
                  maxResults: -1,
                });
          backend = candidate;
          break;
        } catch (e) {
          failure = e;
        }
      }
      if (!detector) throw failure || new Error('Cannot initialize detector');
      self.postMessage({ id, backend });
    } else if (type === 'detect') {
      if (!detector || !bitmap) throw new Error('Detector not ready');
      const start = performance.now(),
        result = await (model.targetScores
          ? detector.detect(bitmap, data.target)
          : detector.detect(bitmap));
      self.postMessage({
        id,
        backend,
        raw: result.detections,
        inferenceMs: performance.now() - start,
      });
    } else throw new Error('Invalid worker request');
  } catch (e) {
    self.postMessage({ id, error: e instanceof Error ? e.message : String(e) });
  } finally {
    bitmap?.close();
  }
};
