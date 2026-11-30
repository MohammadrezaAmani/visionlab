# Photo Organizer

Open `/photo-organizer/`, choose a folder or images, and analyze. The gallery is the main workspace. Use the toolbar for the library, settings, filters and export; select a photo to inspect and edit its tags and metadata. Select multiple photos for bulk editing. A new scan creates a separate catalog; originals remain read-only.

## Model packs

- `bun run vision:photo-tags`: default lightweight TinyCLIP ViT-8M/16 Text-3M INT8 pack (24.3 MB ONNX weights, plus tokenizer/configuration and shared Transformers.js/WASM runtime). The model source is pinned to revision `9463a9c508a344c837ffefe9d724f3827bf2dc79` of `onnx-community/TinyCLIP-ViT-8M-16-Text-3M-YFCC15M-ONNX` (MIT model-card license).
- `bun run vision:photo-ocr`: optional Tesseract OCR pack (12 languages).
- `bun run vision:photo-intelligence`: lightweight pack plus the optional SigLIP 2, OCR and Florence-2 captioning packs.
- `bun run vision:photo-ram`: optional RAM++ tagging model (about 873 MB).
- `bun run vision:photos`: lightweight pack, legacy EfficientNet and optional FaceAPI grouping.

Fast (default): TinyCLIP semantic types, tags, and embeddings. Balanced: TinyCLIP plus physical object detection on photographs and OCR on suitable images **if the OCR pack is available**. Deep: SigLIP 2, Florence-2 captions and OCR on all image types. RAM++ is an explicit optional addition to Balanced/Deep on photographs only. Legacy remains available. New and historical catalogs identify the embedding engine; old SigLIP vectors cannot be ranked with TinyCLIP queries. A resumed old scan requires its original SigLIP pack. Reanalyze to create a separate lightweight catalog.

The joint TinyCLIP graph produces projected image and text embeddings. Text prompts are encoded once per scan, not for every image. The auto backend runs a forward pass before selecting WebGPU and can fall back to WASM. The published quantized model is smaller but may be less accurate than SigLIP 2; the current cosine thresholds are conservative heuristics and are not calibrated on this model. Review type and tag mistakes manually. Corrected type examples can guide a subsequent scan of the same embedding space; this does not fine-tune weights. Model-generated tags and captions are predominantly English. OCR supports the listed languages.

GitHub Pages publishes TinyCLIP, legacy classification, FaceAPI and OCR by default alongside standard detectors. Deep packs and RAM++ require sufficient hosting capacity; use the full external model profile described in [Pages deployment](pages-deployment.md). Desktop profiles: `VISIONLAB_DESKTOP_PHOTOS=none|tags|all`. `tags` is lightweight; `all` includes the heavy packs. Review upstream code and weight licenses before redistribution. No remote inference. Existing heavy files in a local development directory are not deleted automatically.

Existing anonymous face groups remain opt-in, in-session only, with no biometric descriptors exported. JSON includes semantic vectors and recognized text; CSV includes type, caption and OCR; XMP includes tags and caption. Review potentially private metadata before sharing. ZIP/directory copies leave originals untouched.

## Acceptance checks on a real device

1. Install only `vision:photo-tags`, select a folder containing real photos, screenshots and documents; verify a Fast scan does not request OCR, SigLIP, Florence or RAM++ weights. Inspect model-network requests and CPU/GPU fallback.
2. Check type and tags on known labeled images; record precision, recall, unknown rate and latency separately for each profile. Do not interpret cosine scores as probabilities.
3. Open an older catalog, search with its original encoder or start a new lightweight analysis. Ensure no cross-engine vector comparisons occur.
4. On mobile and desktop, in both RTL and LTR, exercise gallery/list, selection, filters, tag edits, settings, library switching, reconnect, cancellation and all export formats. Verify keyboard focus and dialogs, empty/loading/error states, and existing themes.
5. Test actual model inference, the production build, and the desktop bundle. These require downloaded assets and installed dependencies.

For the lightweight tag pack, `bun run vision:photo-tags` installs only TinyCLIP and its runtime; no legacy EfficientNet or detector download is required. Inspect the exact installer plan without making network requests using `node apps/web/scripts/vision-assets.mjs --photo-tags --list-assets` from the repository root. The legacy `vision:photos` pack remains separate.
