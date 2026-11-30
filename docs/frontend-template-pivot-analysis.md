# Pivot analysis extension

## Scope and acceptance

This patch follows `youtv-template-phase-3-storage-media.patch`. It does not modify Spreadsheet or Workbook. It implements local pivot measures calculated **after** aggregation, Gregorian date grouping, numeric bins, leaf-level value filters and Top/Bottom N, sibling running totals and competition ranks, presentation-only collapsing of subtotal rows, conditional formatting, and explicit local configuration save/restore. The existing Showcase Pivot tab uses these capabilities with the application's stored records.

### Semantics

- A derived measure uses the standalone Expression Engine. At creation, `M1`, `M2`, etc. bind to stable aggregate IDs, not array positions; their values are raw aggregates, not display percentages/ranks. Derived measures accept numbers or null; function name/arity and variable references are checked before creation, and runtime errors display `#ERR` (also in CSV). Derived-to-derived references are not supported. Deletion of a required aggregate or computed source is blocked until dependent derived measures are removed.
- `PivotDimension.kind` opts into Gregorian year/quarter/month or numeric bins. Input dates must be ISO civil dates. Invalid nonempty values are grouped explicitly. Bin width must be positive and finite, and bin origin finite; bins are half-open. Numeric bins use JavaScript Number arithmetic (not exact decimal/BigInt); date grouping does not use the display calendar.
- Raw dimension filters apply first; value filters operate on initial raw row-leaf marginals. The cube is rebuilt from selected records so totals, percentages, and drill-through agree. Ties at the Top/Bottom N cutoff use deterministic tuple-ID ordering. A runtime error in a calculated filter measure is displayed and prevents CSV export until fixed/cleared. No rows axis means no leaf value filter.
- Running sums apply only to additive count/sum measures; ranks use competition ranking and descending raw value. Both are scoped to sibling leaf rows in the displayed sort order (rank ignores sort order). Missing values, subtotals and grand totals are not assigned running sums or ranks.
- Collapse affects only rendered rows; CSV includes all groups subject to the current filtering/subtotal settings. Conditional formatting applies to displayed numeric values; percentage thresholds use fractions. First matching rule wins; missing/error values never match. Rules are retained in saved configuration.
- Optional `storageKey` enables explicit save/restore of one versioned configuration per key. Decode is atomic before applying state; incompatible axes, missing dependencies, invalid grouping/filter/format rules, and changed positional legacy formula source order are rejected. It does not save records, collapse state, or editor drafts. LocalStorage writes are last-writer-wins across tabs.

### Verification and limits

The test suite adds seven tests for derived aggregation, binding and expression validation, grouping, leaf filters, sibling analysis, configuration round trips and compatibility checks, collapsing and formatting. Model tests do not establish React/browser interaction or styling. Full app type check requires installed dependencies and generated shadcn sources. Remote aggregation, two-axis virtualization, named configuration collections, advanced calendar grouping and derived-measure dependency DAGs remain outside this patch; all outstanding items in the prior audit remain in scope for subsequent work.
