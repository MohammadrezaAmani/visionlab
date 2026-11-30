# VisionLab desktop (Tauri 2)

Requirements: Bun, stable Rust (https://rustup.rs/), and the platform prerequisites at https://v2.tauri.app/start/prerequisites/. macOS requires Xcode command line tools; Windows requires Microsoft C++ build tools and WebView2; Linux requires WebKitGTK 4.1 and bundler packages (see desktop workflow).

```sh
bun install
bun run desktop:dev
bun run desktop:build
```

Installers are generated under `apps/web/src-tauri/target/release/bundle/`. Desktop compilation does not publish anything to GitHub Pages or change the web output. The manual Desktop packages workflow builds unsigned/locally signed packages where supported; distribution signing and notarization are not configured.

The default desktop bundle includes Lite0, Lite2, YOLOX Nano and YOLOX S. `VISIONLAB_DESKTOP_MODELS=standard` or `VISIONLAB_DESKTOP_MODELS=all` builds a larger package; alternatively use comma-separated IDs from the model registry. These are immutable bundled assets, not browser cache downloads. The web model downloader remains available on the web. The desktop settings list installed model assets but do not download additional weights into a running desktop installation.

Camera access is video-only, initiated by the user, with device selection and requested capture dimensions/rate. Actual settings depend on the hardware and OS. Camera frames are handled in the WebView/worker without IPC round trips. Model execution still uses MediaPipe/ONNX Runtime Web, not Rust-native ONNX, CUDA, Core ML or DirectML. GPU availability depends on the installed WebView; CPU fallback remains available. The decoded-frame scheduler has one outstanding callback and one inference at a time. Native exports are saved using the OS save dialog.

Release acceptance on physical devices: build/install each target; grant/deny/revoke camera access; select built-in and USB camera; start/stop, navigate away, minimize, unplug; test video/images, CSV/JSON/PNG export and model loading with networking disabled. Measure actual preview FPS, inference latency, end-to-end frame rate and memory for each runtime/device. Native build and hardware tests must be run on the target platforms; the JavaScript tests alone do not establish performance or release readiness. iOS/Android native projects are not included; existing PWA remains the mobile path.
