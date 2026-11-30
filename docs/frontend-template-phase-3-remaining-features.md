# Phase 3 — incremental data and form features

Baseline: the previously delivered `youtv-template-phase-3-completion.patch`.
No new dependencies are required for this patch. Continue to use the existing shared UI layer and shadcn primitives. This is not a declaration of complete coverage of the original phase 3 requirements.

## Data table

- Drag column handles to reorder; keyboard/button reordering remains available. Row pinning moves visible-page leaf rows into sticky top/bottom groups; grouping and trees disable it. Pins never resurrect a filtered record.
- Shift-click row selection extends the current page selection. Query-wide selection is opt-in: a remote table must expose a bulk action with `supportsQuerySelection: true`. Its handler receives the full search/filter/sort scope plus excluded IDs. The server must authorize and validate the operation. No server is included.
- Multiple bulk actions use one menu and the existing asynchronous/confirmation lifecycle. The local Showcase includes real batch status updates.
- Facet counts use the local table's faceted row model (other applied filters, not live draft conditions). Remote counts require an authoritative backend and are not invented. Saved filter presets use a table-specific storage key and validate the current schema on load.
- Direct page navigation validates page numbers. Import supports append, skip and upsert through an explicit import policy. The Showcase matches exact trimmed titles only in merge modes; duplicate incoming keys and ambiguous existing keys are rejected. Unmapped fields of matched records are preserved. The same pure planning function is used for preview and commit; commit revalidates against current data. No partial writes occur on validation failure. The existing append-only callback remains supported.

## Workbook

- Two-axis DOM virtualization uses variable-size offsets and visible indices. The underlying cell matrix and formula evaluation remain dense; this is not an unlimited-memory spreadsheet engine.
- Arrow/shift navigation, editing, copy/paste, fill down/right, formatting, resize, freeze panes and workbook-level history use the actual workbook data. The existing JSON serialization includes layout; Excel import/export supports basic cell values, supported formula text, widths, heights, bold/italic, alignment and simple numeric formats. It is not full fidelity Excel round-tripping.
- Cross-sheet A1 references, quoted sheet names, ranges, mixed/absolute references, cycle errors and formula translation on fill/rename/delete are supported. The existing limited arithmetic/function language remains in effect, not the complete Excel function set. Imported unsupported formulas are preserved, but may display an error until opened in a compatible spreadsheet program.

## Form builder

- A validated, serializable form definition compiles to real `SchemaForm` steps and Zod validation, rather than a preview-only editor. The builder edits field labels, keys, types, options, bounds, defaults, read-only/required flags and typed visibility rules. Repeating groups can nest, and rows can be inserted, removed, or reordered.
- Dependencies refer to sibling field names (top-level fields may span steps); cyclic/unknown dependencies and unsafe keys are rejected. Hidden values are removed from validated output. Preview uses the shared inputs; JSON import/export and optional local storage are available. The builder supports the explicit type subset in `builderTypes`; it does not yet expose every specialized input or asynchronous validation option.

## Verification boundary

Pure model and source architecture tests can run with Node's type stripping. Full TypeScript checking of React components, bundling, real browser interaction, accessibility, and installed registry component compatibility require the actual project dependencies. Those checks have not been performed in this environment. The user should retain their existing Bun lockfile and installed shadcn files.

Still open: full DataGrid with range/batch editing, lazy tree loading, remote export and server faceting, richer PivotTable and PropertyGrid, spreadsheet merge and conditional formatting, complete file queue and media capture, rich text and formula authoring outside the worksheet, regional/city data, global density and comprehensive component catalog, translations and browser/accessibility verification.
