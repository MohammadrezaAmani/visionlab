# Frontend template — incremental continuation

Base: `phase-3-workspace-extensions`. Spreadsheet is intentionally unchanged. This is a partial delivery against the user's 14-section audit; it is not a claim of completion of sections 3.1–3.3.

## Acceptance and integration

- SearchSelect: initial rendering does not depend on a portal having been measured, fixed-height virtual window, keyboard navigation, selected value labels, disabled options, configurable selection limit, remote paging and cancellation, query cache, optional creation through consumer callback. Existing consumers use the replacement through `controls.tsx`. The browser-independent model and representative CSS layout were tested; the actual React/Radix portal was not executable here.
- Form builder: safe serializable rule expressions, logical groups, arithmetic and comparisons, conditional visibility/requiredness/disabled state, computed scalar fields, dynamic bounds, option availability, cross-field validation and cycle detection. `compileFormDefinition` and `SchemaForm` consume these rules; submitted values are recomputed and validated. External context is passed by the application, not obtained automatically. This is not a full permissions or workflow engine. Specialized field settings have expanded but do not yet cover every FieldSpec.
- FileQueue: bounded-buffer incremental SHA-256, signature detection for supported formats, priority and concurrency, per-job cancellation, cooperative pause/resume, reordering, retry and duplicate content detection. Hash and scheduler tests use actual bytes and asynchronous processors. Pause is cooperative; arbitrary external processors must honor the supplied checkpoint and signal. No durable queue, resumable transfer or streaming media recorder in this patch.
- CodeEditor: HTML/CSS/XML/YAML/Python/Markdown/Shell in addition to existing languages, editor settings, custom find/replace and SQL completion schema. Language packages are installed by `template:setup` when missing. Full dependency-based type checking remains unverified.
- SavedViews: save query, sort, filters and page size as well as existing layout. Restore restarts at page zero; incompatible query definitions are rejected instead of silently dropping conditions. Older layout-only views remain readable.
- Remote export: paged async iteration with duplicate identity and cursor/total validation, directly written CSV/JSON via File System Access in supported browsers, respecting writable-stream backpressure and aborting failed exports. Existing buffered export remains. Requires a stable server snapshot and consumer-provided loader; identifier tracking still consumes memory proportional to record count. No background server export job or streaming XLSX.

## Verification limits

Standalone tests, strict checks of pure TypeScript modules, syntax/transpile, shell syntax, representative Chromium CSS checks and clean patch application are separate from full application type check, React interactions, accessibility and production performance. Bun, installed application dependencies and generated shadcn sources are unavailable in the reconstruction; npm registry DNS failed. Do not infer full application correctness from model tests.

## Remaining scope

The audit remains the requirements source: foundation/theme/package/catalog; comprehensive inputs, selectors and date/color controls; file transfer and media/image tools; richer editors; complete form builder configuration and layout; unified DataTable/DataGrid editing and views; tree mutation/search; pivot measures/filters; property editors and history; remote mutation/realtime/offline and server integrations; import/export transformations and streaming import; accessibility and multilingual/visual regression. No Spreadsheet work requested in this continuation.
