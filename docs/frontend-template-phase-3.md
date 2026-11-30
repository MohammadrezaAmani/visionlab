# Template foundation — phase 3.1–3.3 (partial, integration unverified)

## Setup

This patch intentionally does not overwrite `src/components/ui`, which has a different API used by the existing IPTV app. The new official shadcn registry namespace is `src/template/shadcn` (Radix Nova, RTL). It is materialized by the setup command; it is **not** included in this patch because the execution environment had no Bun and npm registry DNS failed. The setup command updates `package.json`, `bun.lock` and generated component sources in your checkout. Review and commit these changes. Do not use `--frozen-lockfile` before initial setup. No existing lockfile entries were fabricated.

```sh
bun run --cwd apps/web template:setup
bun run --cwd apps/web template:test
bun run check
bun run build
bun run dev
```

If an earlier setup reported generated paths under `@/template/shadcn` but Vite cannot resolve them, the corrected setup recovers misplaced files from the app or workspace root, checks for conflicts without overwriting differing files, and installs only missing registry components. Both Vite TypeScript configs now declare the alias. Recovery regression tests: `node --test apps/web/scripts/repair-template-paths.test.mjs` (run from the repository root).

Open `/#/template`. The menu entry is Template Lab / آزمایشگاه تمپلیت. The route is lazy-loaded. The record list starts empty. Add a record via the schema form, or import CSV. The worksheet is a text grid, not an Excel formula engine. Record and view preferences are stored locally; worksheet edits are in memory. The existing YouTV data is not changed by the lab.

## Components and contracts

- `src/template/ui/foundation.tsx` contains layout and composition primitives, async actions, image fallback, avatar groups, descriptive lists and virtual lists. The official registry components are installed by `template:setup`; new code imports them directly rather than impersonating them. Legacy API remains in `src/components/ui`.
- `forms/SchemaForm.tsx`: callers provide a Zod schema, stable field names, steps and submit handler. The schema is authoritative; conditions only change field visibility, not validation. For conditional fields, the schema must model the same conditional invariant. Nested dot paths are supported by RHF. Draft storage is opt-in, whitelisted by top-level key and excludes known private types. Do not whitelist private data in custom fields. The form retains values for hidden fields. A full object is passed through Zod on final submit. No email or backend action is implied by a form.
- `forms/controls.tsx`: custom numeric, async/grouped/multiple searchable select, range, file input, capture, tags and key-value controls. File extension/MIME checks are UX checks, not content verification. Camera/audio file capture and screen recording depend on browser permission and support.
- `forms/CalendarPicker.tsx`: date-only values are ISO Gregorian strings; display supports Gregorian, Persian and arithmetic Islamic civil calendars through Intl. Date-range values store start/end. Browser and accessibility testing remains outstanding.
- `data/DataTable.tsx`: data/column definitions and stable row IDs are supplied by callers. Client filtering, sorting, pagination and grouping use TanStack Table. For remote data, supply `remote.query` and `onQueryChange`, and implement the real data fetch externally. Remote export and bulk operations cover loaded rows only, not unseen results. Cursor navigation is supplied through the remote cursor adapter. `onImport` must validate all mapped records before committing them; `onEdit` is responsible for type conversion and validation. CSV export guards common spreadsheet formula injection. XLSX export is dynamically imported. Print is the current rendered view, not the entire data source (virtualized rows may not be present).
- `forms/selectors.tsx`: tree and cascading selection over caller-provided real data, Intl labels for provided codes, and supported IANA timezone enumeration.
- `data/PropertyGrid.tsx`: grouped searchable typed property editing, validation, asynchronous commit and revert.
- `data/PivotTable.tsx`: real row/column grouping and five aggregation functions using `pivot.ts`, including explicit null handling. `data/Spreadsheet.tsx`: controlled text matrix, selection, editing and tab-separated paste; no formulas or huge-sheet virtualization.

## Acceptance / limitations

The current change was tested with Node's type stripping for pure model tests, strict TypeScript for pure model modules, Bash syntax check and patch application. React integration, official registry generation, dependency installation, full TypeScript check, production build, browser and visual/accessibility tests are **not** verified. Setup may reveal upstream registry/API incompatibilities. Do not represent this change as production-ready or as complete coverage of every item in sections 3.1–3.3.

Not yet delivered or complete: sticky row pinning, selection of all server-side records, Excel formula engine, fully virtual spreadsheet, complete geographic dataset adapters, dedicated IP/MAC/coordinate/phone validation widgets, RGB/HSL/gradient editor, advanced mask/rating/year/time-range inputs, full dynamic nested repeatable schema forms, full JSON/code editor, localized Zod error mapping across every language, visual regression, and the full component catalog. No broader execution, SEO, advertisement or storage framework has been added.

### Shared non-native controls

Application-owned template components must not render browser-native selects,
checkboxes, radios, range inputs, or date/time/month/color picker inputs. Use the
shadcn-backed `SelectField`, `CalendarPicker`, `TemporalInput`, `ColorInput`,
`Checkbox`, `RadioGroup`, `Switch`, and `Slider`. Text input uses `Input` or
`Textarea`. Hidden file inputs are permitted to invoke the operating system's
file chooser; browser permission dialogs are outside the UI's control. Generated
registry internals may use hidden native form elements. `template:test` audits
application-owned JSX, excluding the registry itself. This policy applies to the
new template, not the legacy IPTV pages.

`SelectField` preserves caller string values including the empty value and uses
Radix popper positioning so the menu aligns to its trigger; pass the enclosing
layout direction explicitly when embedding it. The filter group heading has its
own layout row so insertion/removal of the clear action cannot collapse the
choice grid. Temporal input serializes local Gregorian ISO strings without a
timezone conversion; the form rejects incomplete values before submission.

### Column settings and card layout

Column settings are a portalled drawer with independent scrolling. Visibility,
order, pinning and local grouping update the same TanStack state used by the
main table; changes apply immediately and Done closes the drawer. Reset also
clears saved sizing. The final visible data column cannot be hidden in the
editor. Pinning is logical start/end (the existing TanStack left/right state).

The built-in card layout uses the available width and renders the visible data
columns with optional `meta.cardRole: 'title' | 'detail' | 'wide'`. The title
uses the first visible non-wide column when no explicit title is available;
wide fields span the whole card. Group rows expose expansion and aggregation,
and tree records retain their expand control. Custom `renderCard` callbacks
still own their content and are responsible for honoring column preferences if
needed. Card layouts do not apply sticky column pinning.

### Record actions

`DataTable` accepts `rowActions(row)` and optional `getRowLabel(row)`. Return the operations applicable to a real record; action IDs must be unique per row. Each operation supplies an `onRun` callback; mark one icon action `primary` for a direct button, and mark destructive operations `destructive` (confirmation is mandatory, with a default if no custom text is supplied). Confirmed actions resolve the latest loaded row by ID and recheck availability; missing or disabled actions fail without running. Async callbacks are awaited, failures are displayed, and successful operations may supply `successMessage`. The utility column is excluded from filters, column settings, cards' data fields and exports. The same actions are available on cards, including custom card renderers; synthetic grouped rows are excluded. `bulkConfirmation` adds a non-native confirmation for existing bulk callbacks. Remote mutations and authorization remain the responsibility of the caller.

The Showcase uses the existing validated record schema for full-record editing, duplication and deletion. Edit forms do not reuse the create form's draft. Bulk deletion uses the same confirmation dialog rather than `window.confirm`.
