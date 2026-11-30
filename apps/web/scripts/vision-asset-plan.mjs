const cdn = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/';
import {
  selectModelAssets,
  modelAssets,
} from '../src/vision/model-registry.mjs';
import { selectPhotoModels, photoFlags } from '../src/vision/photo-models.mjs';
export function assetPlan(args) {
  const photoSelection = selectPhotoModels(args);
  const detectorArgs = args.filter((a) => !photoFlags.includes(a));
  // A photo-only install must not fetch unrelated detector models. No arguments
  // still installs the default detectors used by web development and builds.
  const selected =
    detectorArgs.length || !args.length ? selectModelAssets(detectorArgs) : [];
  const mediaFiles = [
    ['vision_bundle.mjs', cdn + 'vision_bundle.mjs'],
    ...['vision_wasm_internal', 'vision_wasm_nosimd_internal'].flatMap((n) =>
      ['js', 'wasm'].map((ext) => [
        `wasm/${n}.${ext}`,
        cdn + `wasm/${n}.${ext}`,
      ]),
    ),
  ];
  const ort = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
  const ortFiles = [
    'ort.webgpu.min.mjs',
    'ort-wasm-simd-threaded.jsep.mjs',
    'ort-wasm-simd-threaded.jsep.wasm',
  ].map((n) => ['yolox/' + n, ort + n]);
  const files = [
    ...new Map([
      ...(selected.some((m) => m.family === 'mediapipe') ||
      photoSelection.some((m) => m.id === 'classification')
        ? mediaFiles
        : []),
      ...(selected.some((m) => m.family === 'yolox') ||
      photoSelection.some((m) => m.id === 'ram')
        ? ortFiles
        : []),
      ...selected.flatMap(modelAssets),
      ...photoSelection.flatMap((m) => m.assets),
    ]),
  ];
  return files;
}
