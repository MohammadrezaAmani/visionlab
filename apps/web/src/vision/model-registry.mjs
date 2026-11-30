const release =
  'https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/';
const media =
  'https://storage.googleapis.com/mediapipe-models/object_detector/';
const efficient = (id, label, inputEdge, source, prefix) => ({
  id,
  label,
  inputEdge,
  family: 'mediapipe',
  files: { CPU: `${prefix}-int8.tflite`, GPU: `${prefix}-fp32.tflite` },
  urls: {
    CPU: `${media}${source}/int8/1/${source}.tflite`,
    GPU: `${media}${source}/float32/1/${source}.tflite`,
  },
  targetScores: false,
  optional: false,
});
const yolo = (
  id,
  label,
  inputEdge,
  stem,
  parameters,
  map,
  optional = false,
) => ({
  id,
  label,
  inputEdge,
  family: 'yolox',
  file: `yolox/yolox_${stem}.onnx`,
  url: `${release}yolox_${stem}.onnx`,
  parameters,
  map,
  targetScores: true,
  optional,
});
const ssdUrl = media + 'ssd_mobilenet_v2/float32/1/ssd_mobilenet_v2.tflite';
export const models = Object.freeze([
  efficient(
    'lite0',
    'EfficientDet-Lite0',
    320,
    'efficientdet_lite0',
    'efficientdet',
  ),
  efficient(
    'lite2',
    'EfficientDet-Lite2',
    448,
    'efficientdet_lite2',
    'efficientdet-lite2',
  ),
  {
    id: 'ssd-mobilenet-v2',
    label: 'SSD MobileNetV2',
    inputEdge: 256,
    family: 'mediapipe',
    files: {
      CPU: 'ssd-mobilenet-v2-fp32.tflite',
      GPU: 'ssd-mobilenet-v2-fp32.tflite',
    },
    urls: { CPU: ssdUrl, GPU: ssdUrl },
    targetScores: false,
    optional: false,
  },
  yolo('yolox-nano', 'YOLOX-Nano', 416, 'nano', 0.91, 25.8),
  yolo('yolox-tiny', 'YOLOX-Tiny', 416, 'tiny', 5.06, 32.8),
  {
    ...yolo('yolox-s', 'YOLOX-S', 640, 's', 9, 40.5),
    sha256: 'c5c2d13e59ae883e6af3b45daea64af4833a4951c92d116ec270d9ddbe998063',
  },
  yolo('yolox-m', 'YOLOX-M', 640, 'm', 25.3, 47.2),
  yolo('yolox-l', 'YOLOX-L', 640, 'l', 54.2, 50.1),
  yolo('yolox-darknet', 'YOLOX-Darknet53', 640, 'darknet', 63.72, 48, true),
  yolo('yolox-x', 'YOLOX-X', 640, 'x', 99.1, 51.5, true),
]);
export function detectorSpec(id) {
  const model = models.find((m) => m.id === id);
  if (!model) throw new Error(`Unknown detector: ${id}`);
  return model;
}
export function modelOptionLabel(model) {
  return `${model.label} (${model.inputEdge})`;
}
export function supportsTarget(id) {
  return id === 'auto' || detectorSpec(id).targetScores;
}
export function modelAssets(model) {
  return model.family === 'yolox'
    ? [[model.file, model.url]]
    : [...new Map(['CPU', 'GPU'].map((b) => [model.files[b], model.urls[b]]))];
}
export function selectModelAssets(args) {
  if (!args.length) return ['lite0', 'lite2'].map(detectorSpec);
  if (args.length === 1 && args[0] === '--yolox')
    return [detectorSpec('yolox-s')];
  if (args.length === 1 && args[0] === '--standard')
    return models.filter((m) => !m.optional);
  if (args.length === 1 && args[0] === '--all') return [...models];
  if (args.every((a) => a.startsWith('--model=')))
    return [...new Set(args.map((a) => a.slice(8)))].map(detectorSpec);
  throw new Error(
    'Use --standard, --all, --yolox, or --model=<id> (repeatable)',
  );
}
/** Manifest entries are produced only after the installer has validated the local file. */
export function installedModelIds(manifest) {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest))
    throw new Error('Invalid model manifest');
  return models
    .filter((m) =>
      modelAssets(m).every(([path, url]) => {
        const entry = manifest[path];
        return (
          entry?.url === url &&
          typeof entry.sha256 === 'string' &&
          /^[a-f0-9]{64}$/.test(entry.sha256) &&
          Number.isSafeInteger(entry.bytes) &&
          entry.bytes > 1000 &&
          (!m.sha256 || m.sha256 === entry.sha256)
        );
      }),
    )
    .map((m) => m.id);
}
