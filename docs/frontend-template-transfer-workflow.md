# Table transfer workflow

Apply after `youtv-template-phase-3-pivot-analysis.patch`. No dependency or spreadsheet changes.

## Import

- JSON can select the array of records with a JSON Pointer (`/data/items`, `~1` for slash, `~0` for tilde). Optional flattening maps nested object properties to pointer headers. Arrays remain JSON strings in the tabular mapping. Root-array behavior stays the default.
- XML accepts an explicit element path such as `/records/record`. Attributes are prefixed with `@`; repeated child elements become arrays, nested children become objects, and mixed text is available at `#text`. DTD/entity declarations are rejected. The XML parser is browser-based, not XPath or XSLT.
- Automatic mapping prioritizes unambiguous column IDs and then unique labels. Transformations run in order before validation and dry run. Rules support trimming, case normalization, digit normalization, literal replacement and defaults for empty strings. They do not execute arbitrary code. An empty replacement search is invalid.
- Tables with a `persistenceKey` can save named mapping/transform/merge-mode presets. Mapping is resolved by unique source header, not file column index. Source parsing settings (encoding, worksheet, pointer) are intentionally not in these presets. A stale or ambiguous preset fails without modifying the mapping.
- Row-level mapping/validation errors can be downloaded as a CSV. Merge policy validation continues to use the consumer's atomic dry-run implementation; it may report only the first policy error.
- Commit history records the file name, submitted row count, merge mode, timestamp and whether the consumer callback resolved or rejected. It does not claim that every submitted row was inserted. A storage failure is reported separately from the commit outcome. The history can be cleared without removing records.

## Export

The DataTable Export button opens a column/format/scope dialog. Column ordering and selection do not change the table view. `TableColumn.meta.exportable: false` excludes a column from exports, even if it is displayed. Table configuration is not an authorization mechanism; a backend must enforce data access.

Available scope depends on the table: selected rows, filtered local records, loaded server page, all selected server results, all server results, or streaming server results. Server-wide options require an actual export adapter and preserve the query selection exclusions. CSV/JSON/XLSX and print preview use the same chosen column order. Streaming supports CSV/JSON only, using the existing File System Access adapter. Export presets store named ordered column sets and reject stale column IDs.

Print preview shows the first 20 rows and mounts a separate non-virtualized print document with all output rows. The browser print dialog supplies PDF saving; there is no direct PDF generator. Printing and buffered exports still materialize all selected data. Prefer streaming for large server datasets.

## Verification

The new test suite is imported by `data/model.test.mts`, so the existing template test script runs it. Tested models include safe nested paths, transformation order and validation, header mapping, stale presets and history. Full React compilation and actual print/DOMParser interaction require the user's installed dependencies and browser. Large-file transactional import, full policy error accumulation, background export jobs, advanced remote synchronization and other original requirements are not implemented by this patch.
