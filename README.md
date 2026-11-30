# VisionLab

Online Object Detection · Online Object Counter · Photo Organizer

```sh
bun install
bun run vision:assets
bun run dev
```

```sh
bun run check
bun run test       # Web, shared UI/model tests, and Worker regressions
bun run test:unit  # Same suites without local HTTP integration tests
bun run build
```

Node 22+ and Bun are required. The asset command downloads pinned MediaPipe Tasks Vision 0.10.14 and Google's EfficientDet-Lite0 int8/float32 v1 model files into `apps/web/public/vision-assets/`. Dev/build also run this command. No inference backend is required. Camera access requires HTTPS or localhost. Videos report counts per analyzed frame, not unique objects across the full recording. COCO class names are canonical model labels. For production redistribution, review the separate model and SDK license terms; original assets are fetched from their upstream versioned locations. Upstream references: https://ai.google.dev/edge/mediapipe/solutions/vision/object_detector/web_js and https://github.com/google-ai-edge/mediapipe-samples-web.

The static site serves `/object-detection/`, `/object-counter/`, `/photo-organizer/`, and `/settings/` under `VITE_BASE_PATH`. Old YouTV pages and their UI tests are archived under `archive/youtv/`. The original shared template and theme library remain in place.

For GitHub Pages, model hosting, the full catalog and deployment diagnostics, see [Pages deployment](docs/pages-deployment.md).

Development commands, formatting, and the local Git history are documented in [the development guide](docs/development.fa.md). Format source with `bun run format` and verify it with `bun run format:check`; these commands fetch the pinned Prettier 3.9.10 CLI when it is not already cached.
