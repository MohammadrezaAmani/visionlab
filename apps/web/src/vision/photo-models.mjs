const face = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/';
const faceNetworks = [
  'tiny_face_detector_model',
  'face_landmark_68_model',
  'face_recognition_model',
];
const tf = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/';
const semanticRuntime = [
  'transformers.min.js',
  'ort-wasm-simd-threaded.jsep.mjs',
  'ort-wasm-simd-threaded.jsep.wasm',
].map((n) => ['photos/transformers/' + n, tf + n]);
export const tinyModelId =
  'onnx-community/TinyCLIP-ViT-8M-16-Text-3M-YFCC15M-ONNX';
export const semanticModelId = 'onnx-community/siglip2-base-patch16-224-ONNX';
export const captionModelId = 'onnx-community/Florence-2-base-ft';
const hf = (id, revision, names) =>
  names.map((n) => [
    'photos/models/' + id + '/' + n,
    `https://huggingface.co/${id}/resolve/${revision}/${n}`,
  ]);
const tiny = hf(tinyModelId, '9463a9c508a344c837ffefe9d724f3827bf2dc79', [
  'config.json',
  'preprocessor_config.json',
  'tokenizer.json',
  'tokenizer_config.json',
  'onnx/model_quantized.onnx',
]);
const siglip = hf(semanticModelId, 'ba1f3b0843f24bc5417d38e19c37b287d719b2f4', [
  'config.json',
  'preprocessor_config.json',
  'tokenizer.json',
  'tokenizer_config.json',
  'onnx/text_model_quantized.onnx',
  'onnx/vision_model_quantized.onnx',
]);
const florence = hf(
  captionModelId,
  'e88a44eaf3791a35eae0c5a47b3dbcd36e67eb6f',
  [
    'config.json',
    'generation_config.json',
    'preprocessor_config.json',
    'tokenizer.json',
    'tokenizer_config.json',
    ...[
      'embed_tokens',
      'encoder_model',
      'decoder_model_merged',
      'vision_encoder',
    ].map((n) => 'onnx/' + n + '_quantized.onnx'),
  ],
);
const tess = 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.0/dist/';
const tessCore = 'https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0/';
export const ocrLanguages = [
  'eng',
  'fas',
  'ara',
  'deu',
  'fra',
  'spa',
  'jpn',
  'chi_sim',
  'chi_tra',
  'kor',
  'rus',
  'tur',
];
const ocr = [
  ...['tesseract.min.js', 'worker.min.js'].map((n) => [
    'photos/ocr/' + n,
    tess + n,
  ]),
  ...['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'].map(
    (n) => ['photos/ocr/core/' + n, tessCore + n],
  ),
  ...ocrLanguages.map((n) => [
    'photos/ocr/lang/' + n + '.traineddata.gz',
    `https://tessdata.projectnaptha.com/4.0.0_fast/${n}.traineddata.gz`,
  ]),
];
const ramBase =
  'https://huggingface.co/CannotFindObject/RAM_ONNX/resolve/6c4ca81fb841e359c043c1e8f92f62bf5c3b8c18/';
const ram = [
  [
    'photos/ram/ram_plus_int8.onnx',
    'https://huggingface.co/anakhiu/ram-plus-onnx-int8/resolve/f5226bd4d7667a08fe475b95dcf0be66c86aa4fb/ram_plus_int8.onnx',
  ],
  ...['ram_tag_list.txt', 'ram_tag_list_threshold.txt'].map((n) => [
    'photos/ram/' + n,
    ramBase + n,
  ]),
];
export const photoModels = Object.freeze([
  {
    id: 'classification',
    label: 'EfficientNet-Lite0',
    assets: [
      [
        'photos/efficientnet-lite0.tflite',
        'https://storage.googleapis.com/mediapipe-models/image_classifier/efficientnet_lite0/float32/1/efficientnet_lite0.tflite',
      ],
    ],
  },
  {
    id: 'tiny',
    label: 'TinyCLIP (INT8 · 24.3 MB weights)',
    assets: [...semanticRuntime, ...tiny],
  },
  {
    id: 'semantic',
    label: 'SigLIP 2 Base (INT8)',
    assets: [...semanticRuntime, ...siglip],
  },
  { id: 'ocr', label: 'Tesseract OCR (12 languages)', assets: ocr },
  {
    id: 'caption',
    label: 'Florence-2 Base FT (INT8)',
    assets: [...semanticRuntime, ...florence],
  },
  { id: 'ram', label: 'RAM++ (INT8 · 873 MB)', assets: ram },
  {
    id: 'faces',
    label: 'FaceAPI',
    assets: [
      ['photos/face/face-api.esm.js', face + 'dist/face-api.esm.js'],
      ['photos/face/LICENSE', face + 'LICENSE'],
      ...faceNetworks.flatMap((n) =>
        ['.bin', '-weights_manifest.json'].map((s) => [
          'photos/face/model/' + n + s,
          face + 'model/' + n + s,
        ]),
      ),
    ],
  },
]);
export function photoModel(id) {
  const spec = photoModels.find((p) => p.id === id);
  if (!spec) throw new Error('Unknown photo model: ' + id);
  return spec;
}

// Keep standard deployments within a reasonable size. Deep models are explicit opt-ins.
export function selectPhotoModels(args) {
  const ids = new Set();
  if (args.includes('--photos'))
    for (const id of ['classification', 'faces', 'tiny']) ids.add(id);
  if (args.includes('--photo-tags')) for (const id of ['tiny']) ids.add(id);
  if (args.includes('--photo-intelligence'))
    for (const id of ['tiny', 'semantic', 'ocr', 'caption']) ids.add(id);
  if (args.includes('--photo-ocr')) ids.add('ocr');
  if (args.includes('--photo-ram')) ids.add('ram');
  return photoModels.filter((m) => ids.has(m.id));
}
export const photoFlags = [
  '--photos',
  '--photo-tags',
  '--photo-intelligence',
  '--photo-ram',
  '--photo-ocr',
];
export function removablePhotoPaths(model) {
  return model.assets
    .map(([p]) => p)
    .filter(
      (p) =>
        !photoModels.some(
          (other) =>
            other.id !== model.id && other.assets.some(([q]) => q === p),
        ),
    );
}
export const smallPhotoAsset = (path) =>
  path.startsWith('photos/models/') && path.endsWith('.json');
