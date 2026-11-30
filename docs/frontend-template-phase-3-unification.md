# Phase 3: shared UI migration and functional expansion (partial)

Apply after `youtv-template-phase-3-overlay-button-fix.patch`. No dependency manifest or lockfile changes; the existing shadcn registry must already be installed by the earlier setup.

## Changes

- Remove `src/components/ui` and migrate legacy product consumers to the shared template UI. Preserve product-specific layout and domain logic. A root direction/tooltip/confirmation provider replaces browser confirmations. Shared inputs, select, slider, dialog and button consume installed shadcn primitives. Existing layout CSS remains; this is not proof of visual parity across all routes.
- Add content/layout components and live examples. Add IP/MAC normalization, geographic coordinates, durations in seconds, rating and JSON editor (validation, formatting, minification and structure preview). Integrate specialized validation into SchemaForm; Zod remains authoritative for requiredness and application constraints.
- Calendar navigation: direct month/year selection in Gregorian, Persian and civil Islamic calendars, ISO date storage.
- Advanced filters: nested AND/OR groups, typed operators, emptiness and relative dates. Local table evaluates the expression; remote consumers must explicitly support and implement the expression contract. The basic and advanced draft applies together; remote results are not simulated.
- Worksheet: arithmetic, cell references, ranges, SUM/AVERAGE/MIN/MAX/COUNT, dependency recalculation and error propagation; no eval. Not an Excel-compatible full spreadsheet.
- Pivot: multiple row/column dimensions and measures, marginal totals from source records, sorting, drill-through and CSV export.

## Verification

In the patch-authoring environment, run the existing seven Node test files (25 tests), strict TypeScript for independent model modules, source syntax checks and patch application checks. The generated registry and installed dependencies are not present; Bun and registry downloads were unavailable. Full React type checking, production build, actual browser interaction, accessibility and visual regression remain unverified.

On the installed project, run:

```
bun run --cwd apps/web template:test
bun run check
bun run build
bun run --cwd apps/web test
bun run dev
```

## Outstanding scope

This is not closure of sections 3.1–3.3. Still required: full component catalog and design token/density/locale/visual contracts; full specialized financial/scientific/masked/phone/unit inputs, geographic datasets, advanced color/time inputs, media capture and file queues; real code/formula/query editors and nested dynamic form arrays; remote fetch/cache adapters, all-results server selection, row pinning, column drag/reorder, saved views, virtualized cards/columns, typed cell editing and keyboard DataGrid, full import/export; lazy TreeTable; multi-sheet spreadsheet with formatting and virtualization; pivot subtotals and calculated fields; nested PropertyGrid. Do not present existing primitive wrappers as completion of these items.
