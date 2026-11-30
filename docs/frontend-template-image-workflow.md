# Shared image workflow (incremental delivery)

Base: document-editors patch applied to youtv-full-latest.zip. No Spreadsheet changes.

## Contracts

- `FileDropzone` uses the existing FileInspector, shared buttons/dialog and validation. PNG/JPEG/WebP get a lazily-loaded edit button. Directory inputs keep their paths and are not edited. The optional `view="gallery"` uses the existing responsive `VirtualGrid`; SchemaForm selects it for image-only MIME accept lists. The gallery is not a second file store.
- `react-easy-crop` 5.x handles interaction, touch, positioning and the crop region. Installation uses the existing setup script. Its coordinates are relative to the rotated image; rotations in this implementation are quarter turns. Reference: https://github.com/ValentinH/react-easy-crop/blob/main/docs/docs/props.md
- The actual image is decoded and binary signature checked; the render plan checks bounds and the configurable output pixel budget. A single output canvas applies rotation, crop and resampling directly. An unsupported encoder or null Blob is an error, not an implicitly different format. JPEG is composited over white. Output is a still image; animation, metadata and original color profiles are not guaranteed to survive. Object URLs are revoked when the corresponding file changes or the component unmounts.
- Output is previewed before the user chooses download or replacement. The source file is not modified. Replacements are checked against the current controlled file list and accept/size/count policy; a missing or ambiguous original is rejected. The current form value is updated through its original callback. Image processing stays local.
- Pixel budget defaults to 32 million output pixels, configurable through `ImageEditButton` / `ImageEditorProps`. It is not a source image decode memory bound. Cancellation discards results; it does not interrupt synchronous canvas drawing or browser encoding already underway.
- Showcase > Inputs > Image editing uses actual user-selected images. No sample data is shipped.

## Verification

`template:test` imports the two new pure model cases through `forms/model.test.mts`. Optional browser test after Vite is running: `await import('/scripts/image-editor.browser-test.ts').then(m=>m.runImageEditorBrowserTest())`. It checks real PNG encoding/decoding, rotated/cropped/resized pixels and cancellation with a synthetic test-only fixture. Browser rendering was not verified in the restricted execution environment. A separate local Skia raster check exercised all four rotation transforms. Full React checking requires installed registry and dependencies.

## Still open

Annotation, arbitrary-angle rotation, persisted edit recipes, image metadata/EXIF editor, dedicated thumbnail generation for large originals, advanced image processing, comprehensive keyboard/assistive-technology verification and complete browser end-to-end tests. Other original template backlog items remain unchanged.
