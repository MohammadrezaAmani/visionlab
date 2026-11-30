# Optional YOLOX-S detector

- Official Megvii ONNX release `0.1.1rc0`, Apache-2.0: https://github.com/Megvii-BaseDetection/YOLOX/tree/main/demo/ONNXRuntime
- Weight SHA-256 `c5c2d13e59ae883e6af3b45daea64af4833a4951c92d116ec270d9ddbe998063`, cross-reference: https://huggingface.co/skillsafe-ai/yolox-s
- ONNX Runtime Web 1.22.0 (MIT): https://onnxruntime.ai/docs/tutorials/web/deploy.html
- `bun run vision:yolox` installs the optional model/runtime separately; standard dev/build does not download this option. Run installation before deploying a build that offers it. The model is selected explicitly in both tools. Its weights are verified and cached locally; browser cache may be evicted. No image or video is uploaded.
- Image counter supports target-class inference using the class's actual output probability multiplied by objectness. This is not class relabeling or a class-agnostic exemplar counting model. Image counter removes only near-identical conflicting boxes; detection mode retains separate classes. Preview resolution is independent of tiled inference input.
- Geometry and decoding tests use synthetic output tensors solely as test fixtures. Browser inference, speed and recall for aerial sheep images require the real downloaded model and original image; they were not verified in the offline development environment.

## Expanded detector catalog

The model selector for both tools uses `src/vision/model-registry.mjs`. It supports the official YOLOX Nano/Tiny/S/M/L/Darknet53/X ONNX exports and MediaPipe EfficientDet-Lite0/Lite2 and SSD MobileNetV2. The standard deployment installs eight models; Darknet53 and X are optional because of their memory and download cost. All models are processed on the user's device and share the existing counting, tracking and export pipeline. YOLOX models retain actual target-class scores. No additional inference library is needed.

- `bun run vision:models`: standard set (including existing models; validated local downloads are reused).
- `node apps/web/scripts/vision-assets.mjs --model=yolox-x`: install an optional model; repeat `--model=...` for several, then refresh the app. `--all` is suitable for local experimentation, not default GitHub Pages deployment.
- The deployment manifest records the SHA-256 of each upstream artifact. YOLOX-S and existing EfficientDet-Lite2 weights retain their preexisting independent pins; the new weights are checked against the installer-generated manifest, which is not an independently published checksum. The CI verifier checks actual deployed files. The model selector disables choices missing from the inventory. Model weights and runtime are not downloaded by visitors until inference requires them.
- Models remain COCO detectors, not arbitrary-class counting models. New weight files and browser inference were not available for testing in the offline environment. Model speed and counting accuracy need benchmarking on real images/devices.
