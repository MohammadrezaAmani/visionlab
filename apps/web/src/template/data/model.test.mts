import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveRowAction } from './row-action-model.ts';
import { matchesFilter, encodeCSV, parseCSV, mapCSV } from './model.ts';
test('typed filters, blank and date end bounds', () => {
  assert.equal(matchesFilter(0, { kind: 'number', min: '0', max: '1' }), true);
  assert.equal(
    matchesFilter(null, { kind: 'number', min: '0', max: '1' }),
    false,
  );
  assert.equal(
    matchesFilter('2026-11-28T23:59:59Z', {
      kind: 'date',
      min: '2026-11-28',
      max: '2026-11-28',
    }),
    true,
  );
  assert.equal(
    matchesFilter('Persian', { kind: 'text', value: ' PERS ' }),
    true,
  );
  assert.equal(matchesFilter('a', { kind: 'set', values: ['b'] }), false);
});
test('CSV multiline, quotes, unicode, blank and formula protection', () => {
  const rows = parseCSV(
    encodeCSV(
      ['نام', 'text'],
      [
        ['آزمایش', 'one,"two"\nthree'],
        ['=1+1', ''],
        [-2, 'x'],
      ],
    ),
  );
  assert.deepEqual(rows, [
    ['نام', 'text'],
    ['آزمایش', 'one,"two"\nthree'],
    ["'=1+1", ''],
    ['-2', 'x'],
  ]);
  assert.throws(() => parseCSV('a,"bad'));
  assert.throws(() => parseCSV('a,"b"x'));
  assert.throws(() => mapCSV([['a', 'b'], ['a']], { x: 0 }));
  assert.deepEqual(mapCSV(rows, { label: 1 })[0], {
    label: 'one,"two"\nthree',
  });
});
test('numeric filtering rejects whitespace, booleans and nondecimal strings', () => {
  for (const v of [' ', true, '0x10'])
    assert.equal(
      matchesFilter(v, { kind: 'number', min: '0', max: '20' }),
      false,
    );
  assert.equal(
    matchesFilter('2024-02-30', {
      kind: 'date',
      min: '2024-02-01',
      max: '2024-03-05',
    }),
    false,
  );
});

test('row action resolves latest record and rejects absent or disabled actions', () => {
  const rows = new Map([['a', { id: 'a', title: 'old', locked: false }]]);
  const getRow = (id: string) => rows.get(id);
  const getActions = (row: NonNullable<ReturnType<typeof getRow>>) => [
    { id: 'edit' },
    { id: 'delete', disabled: row.locked ? 'Locked' : false },
  ];
  assert.equal(
    resolveRowAction('a', 'delete', getRow, getActions)?.row.title,
    'old',
  );
  rows.set('a', { id: 'a', title: 'new', locked: true });
  assert.equal(
    resolveRowAction('a', 'edit', getRow, getActions)?.row.title,
    'new',
  );
  assert.equal(resolveRowAction('a', 'delete', getRow, getActions), undefined);
  assert.equal(resolveRowAction('a', 'unknown', getRow, getActions), undefined);
  rows.delete('a');
  assert.equal(resolveRowAction('a', 'edit', getRow, getActions), undefined);
});
import { evaluateSheet, cellAddress } from './sheet-formula.ts';
test('worksheet calculates precedence, references, ranges and recalculates changes', () => {
  const sheet = [
    ['2', '3', '=A1+B1*4', '=SUM(A1:C1)'],
    ['', '=AVERAGE(A1:B1)', '=2^3^2', '=-2^2'],
  ];
  assert.deepEqual(evaluateSheet(sheet), [
    ['2', '3', 14, 19],
    ['', 2.5, 512, -4],
  ]);
  sheet[0]![0] = '4';
  assert.equal(evaluateSheet(sheet)[0]![3], 23);
  assert.deepEqual(cellAddress('AA10'), [9, 26]);
});
test('worksheet handles cycles, division by zero, invalid syntax and reference bounds', () => {
  assert.deepEqual(
    evaluateSheet([['=B1', '=A1', '=1/0', '=Z99', '=alert(1)', '=AVERAGE()']]),
    [['#CYCLE!', '#CYCLE!', '#DIV/0!', '#REF!', '#ERROR!', '#DIV/0!']],
  );
  assert.deepEqual(
    evaluateSheet([
      ['not a number', '0', '=COUNT(A1:B1)', '=SUM(A1:B1)', '=A1+1'],
    ]),
    [['not a number', '0', 1, 0, '#VALUE!']],
  );
});
import {
  evaluateAdvancedFilter,
  validateAdvancedFilter,
  type FilterGroup,
  type AdvancedField,
} from './advanced-filter.ts';
test('advanced filters compose nested AND/OR, typed numbers, booleans and relative calendar dates', () => {
  const fields: AdvancedField[] = [
    { id: 'status', label: 'Status', kind: 'text' },
    { id: 'amount', label: 'Amount', kind: 'number' },
    { id: 'date', label: 'Date', kind: 'date' },
    { id: 'enabled', label: 'Enabled', kind: 'boolean' },
    { id: 'notes', label: 'Notes', kind: 'text' },
  ];
  const root: FilterGroup = {
    id: 'root',
    type: 'group',
    join: 'and',
    children: [
      {
        id: 'g',
        type: 'group',
        join: 'or',
        children: [
          {
            id: 'a',
            type: 'condition',
            field: 'status',
            operator: 'eq',
            value: 'active',
          },
          {
            id: 'b',
            type: 'condition',
            field: 'status',
            operator: 'eq',
            value: 'complete',
          },
        ],
      },
      {
        id: 'c',
        type: 'condition',
        field: 'amount',
        operator: 'gt',
        value: '۱۰۰',
      },
      {
        id: 'd',
        type: 'condition',
        field: 'date',
        operator: 'last-days',
        value: '30',
      },
      {
        id: 'e',
        type: 'condition',
        field: 'enabled',
        operator: 'eq',
        value: 'false',
      },
      {
        id: 'f',
        type: 'condition',
        field: 'notes',
        operator: 'not-empty',
        value: '',
      },
    ],
  };
  assert.equal(validateAdvancedFilter(root, fields), true);
  const row: Record<string, unknown> = {
    status: 'complete',
    amount: 101,
    date: '2026-11-01',
    enabled: false,
    notes: 'ok',
  };
  const match = () =>
    evaluateAdvancedFilter(
      root,
      fields,
      (id) => row[id],
      new Date('2026-11-28T00:00:00Z'),
    );
  assert.equal(match(), true);
  row.amount = 100;
  assert.equal(match(), false);
  row.amount = 101;
  row.notes = ' ';
  assert.equal(match(), false);
  row.notes = 'ok';
  row.date = '2026-10-29';
  assert.equal(match(), false);
  const invalid = structuredClone(root);
  invalid.children.push({
    id: 'x',
    type: 'condition',
    field: 'missing',
    operator: 'eq',
    value: '1',
  });
  assert.equal(validateAdvancedFilter(invalid, fields), false);
});

import { jsonTable, inspectImport, mergeRecords } from './import-model.ts';
test('JSON import preserves values and reports all invalid rows before commit', () => {
  const data = jsonTable(
    '[{"id":"a","count":0},{"id":"b","count":null},{"id":"c","count":2}]',
  );
  const report = inspectImport(data, { id: 0, count: 1 }, (row) =>
    row.count === '' ? 'Missing amount' : undefined,
  );
  assert.deepEqual(report.rows, [
    { id: 'a', count: '0' },
    { id: 'c', count: '2' },
  ]);
  assert.deepEqual(report.issues, [{ row: 3, message: 'Missing amount' }]);
  assert.deepEqual(
    mergeRecords(
      [{ id: 'a', count: 1 }],
      [
        { id: 'a', count: 2 },
        { id: 'b', count: 3 },
      ],
      'upsert',
      (r) => r.id,
      (_, r) => r,
    ),
    [
      { id: 'a', count: 2 },
      { id: 'b', count: 3 },
    ],
  );
});
import { RemoteSource } from './remote-source.ts';
test('remote source ignores late replies, supports retry, and caches only successful pages', async () => {
  let finish: (page: { rows: number[] }) => void = () => {};
  let count = 0;
  const source = new RemoteSource<number, string>(
    async (q) => {
      count++;
      if (q === 'slow')
        return new Promise((resolve) => {
          finish = resolve;
        });
      if (q === 'retry' && count === 3) throw new Error('transient');
      return { rows: [count] };
    },
    { ttlMs: 10000, maxEntries: 2, retries: 1, shouldRetry: () => true },
  );
  const slow = source.request('slow');
  assert.deepEqual(await source.request('fast'), {
    status: 'ready',
    page: { rows: [2] },
  });
  finish({ rows: [1] });
  assert.deepEqual(await slow, { status: 'aborted' });
  assert.deepEqual(await source.request('fast'), {
    status: 'ready',
    page: { rows: [2] },
  });
  assert.equal(count, 2);
  assert.deepEqual(await source.request('retry'), {
    status: 'ready',
    page: { rows: [4] },
  });
  source.invalidate();
  assert.deepEqual(await source.request('fast'), {
    status: 'ready',
    page: { rows: [5] },
  });
});
import {
  decodeWorkbook,
  validSheetName,
  pushHistory,
  undoHistory,
  redoHistory,
} from './workbook-model.ts';
test('workbook import validates sheets and history is reversible', () => {
  const a = { active: 'a', sheets: [{ id: 'a', name: 'One', cells: [['1']] }] },
    b = { ...a, sheets: [{ id: 'a', name: 'One', cells: [['=1+2']] }] };
  assert.deepEqual(decodeWorkbook(a), a);
  assert.equal(validSheetName('one', a), false);
  assert.throws(() => decodeWorkbook({ ...a, active: 'missing' }));
  const h = pushHistory({ past: [], present: a, future: [] }, b);
  assert.deepEqual(undoHistory(h).present, a);
  assert.deepEqual(redoHistory(undoHistory(h)).present, b);
});
import { cleanView } from './saved-views.ts';
test('saved view ignores deleted columns and preserves at least one visible column', () => {
  const view = cleanView(
    {
      id: 'a',
      name: 'Saved',
      visibility: { a: false, b: false, removed: true },
      order: ['b', 'b', 'removed'],
      pinning: { left: ['a'], right: ['a', 'b'] },
      sizing: { a: 100, b: -5 },
      grouping: ['removed', 'b'],
      view: 'table',
    },
    ['a', 'b'],
  );
  assert.deepEqual(view.visibility, { a: true, b: false });
  assert.deepEqual(view.order, ['b']);
  assert.deepEqual(view.pinning, { left: ['a'], right: ['b'] });
  assert.deepEqual(view.sizing, { a: 100 });
  assert.deepEqual(view.grouping, ['b']);
});

import {
  moveBefore,
  pinRecord,
  partitionRows,
  selectRange,
  selectionForPage,
  updateQuerySelection,
  decodeFilterPresets,
} from './table-operations.ts';
test('column reorder and row pinning preserve identities and never resurrect filtered rows', () => {
  assert.deepEqual(moveBefore(['a', 'b', 'c'], 'c', 'a'), ['c', 'a', 'b']);
  assert.deepEqual(moveBefore(['a', 'b'], 'x', 'a'), ['a', 'b']);
  const pins = pinRecord(
    pinRecord({ top: ['gone'], bottom: [] }, 'b', 'top'),
    'a',
    'bottom',
  );
  assert.deepEqual(
    partitionRows(['a', 'b', 'c'], (v) => v, pins),
    { top: ['b'], center: ['c'], bottom: ['a'] },
  );
  assert.deepEqual(pinRecord(pins, 'b', 'bottom'), {
    top: ['gone'],
    bottom: ['a', 'b'],
  });
});
test('range selection and query-wide exclusion survive page changes', () => {
  assert.deepEqual(selectRange(['a', 'b', 'c'], 'a', 'c', true, { z: true }), {
    a: true,
    b: true,
    c: true,
    z: true,
  });
  assert.deepEqual(
    selectRange(['a', 'b', 'c'], 'a', 'b', false, {
      a: true,
      b: true,
      c: true,
    }),
    { c: true },
  );
  const all = { scope: 'q', excludedIds: ['other'] };
  const next = updateQuerySelection(all, ['a', 'b'], { a: true });
  assert.deepEqual(next.excludedIds, ['other', 'b']);
  assert.deepEqual(selectionForPage(['b', 'c'], next), { c: true });
  assert.deepEqual(updateQuerySelection(next, ['b'], { b: true }).excludedIds, [
    'other',
  ]);
});
test('saved filters validate current schema, malformed trees and numeric bounds', () => {
  const fields = [{ id: 'amount', kind: 'number' as const }];
  const preset = {
    id: 'p',
    name: 'Test',
    filters: [{ id: 'amount', value: { kind: 'number', min: '۱', max: '2' } }],
  };
  assert.deepEqual(decodeFilterPresets([preset], fields)[0]?.filters, [
    { id: 'amount', value: { kind: 'number', min: '1', max: '2' } },
  ]);
  assert.throws(() => decodeFilterPresets([preset, preset], fields));
  assert.throws(() => decodeFilterPresets([preset], []));
  assert.throws(() =>
    decodeFilterPresets(
      [{ ...preset, advanced: { type: 'group', id: 'r', join: 'and' } }],
      fields,
      [],
    ),
  );
  assert.throws(() =>
    decodeFilterPresets(
      [
        {
          ...preset,
          filters: [
            { id: 'amount', value: { kind: 'number', min: '5', max: '2' } },
          ],
        },
      ],
      fields,
    ),
  );
});

import {
  evaluateWorkbook,
  shiftFormula,
  rewriteSheetReferences,
} from './sheet-formula.ts';
test('workbook resolves quoted sheet names, ranges, absolute refs, and cross-sheet cycles', () => {
  const sheets = [
    {
      id: 'a',
      name: 'Sales 2026',
      cells: [
        ['2', '3'],
        ['=Budget!B1', '4'],
      ],
    },
    {
      id: 'b',
      name: 'Budget',
      cells: [
        ["=SUM('Sales 2026'!$A$1:B1)", "='Sales 2026'!A2"],
        ["='Missing'!A1", '=A1*2'],
      ],
    },
  ];
  const values = evaluateWorkbook(sheets);
  assert.deepEqual(values.get('b'), [
    [5, '#CYCLE!'],
    ['#REF!', 10],
  ]);
  assert.equal(values.get('a')?.[1]?.[0], '#CYCLE!');
  assert.equal(
    shiftFormula("=SUM('Sales 2026'!$A1:B$2)+$C$3", 2, 1),
    "=SUM('Sales 2026'!$A3:C$2)+$C$3",
  );
  assert.equal(shiftFormula('=A1', -1, 0), '=#REF!');
  assert.equal(
    rewriteSheetReferences("='Sales 2026'!A1+Budget!A1", 'Sales 2026', "New's"),
    "='New''s'!A1+Budget!A1",
  );
  assert.equal(rewriteSheetReferences('=Budget!A1', 'Budget'), '=#REF!');
});

import {
  offsets,
  visibleIndices,
  fitFrozen,
  revealOffset,
  fillCells,
  pasteCells,
  regionOf,
  emptyLayout,
  applyFormat,
  decodeSheetLayout,
  displayCell,
} from './worksheet-model.ts';
test('worksheet viewport only renders visible ranges and frozen cells with variable dimensions', () => {
  const points = offsets(10000, 40, { '1': 80 });
  assert.equal(points[2], 120);
  const visible = visibleIndices(points, 40000, 400, 2, 1);
  assert.deepEqual(visible.slice(0, 2), [0, 1]);
  assert.ok(visible.length < 20);
  assert.ok(visible[2]! > 900);
  assert.equal(fitFrozen(points, 100, 200), 2);
  assert.equal(revealOffset(points, 1, 1000, 300, 2), 1000);
  assert.equal(revealOffset(points, 3, 1000, 300, 2), 40);
});
test('worksheet fill translates relative formulas, paste expands and format survives decode', () => {
  const filled = fillCells(
    [
      ['=A1+$B$1', ''],
      ['', ''],
      ['', ''],
    ],
    regionOf([0, 0], [2, 0]),
    'down',
  );
  assert.equal(filled[2]?.[0], '=A3+$B$1');
  assert.deepEqual(
    pasteCells(
      [['x']],
      [0, 1],
      [
        ['a', 'b'],
        ['c', 'd'],
      ],
    ),
    [
      ['x', 'a', 'b'],
      ['', 'c', 'd'],
    ],
  );
  const layout = applyFormat(emptyLayout(), regionOf([0, 0], [0, 1]), {
    number: 'percent',
    decimals: 1,
    bold: true,
  });
  assert.equal(displayCell('0.12', layout.formats['0:0'], 'en-US'), '12.0%');
  assert.equal(
    decodeSheetLayout(layout, [['', '']]).formats['0:1']?.bold,
    true,
  );
  assert.throws(() =>
    decodeSheetLayout({ ...layout, freezeColumns: 5 }, [['', '']]),
  );
});
test('formula shifts preserve quoted text and function identifiers', () => {
  assert.equal(shiftFormula('=LOG10(A1)+"A1"', 1, 1), '=LOG10(B2)+"A1"');
  assert.equal(
    rewriteSheetReferences('="Budget!A1"+Budget!A1', 'Budget', 'Plan'),
    '="Budget!A1"+\'Plan\'!A1',
  );
});
import { planImport } from './import-model.ts';
test('import preview and commit share atomic append, skip and update semantics', () => {
  const existing = [{ key: 'a', amount: 2, notes: 'preserved' }];
  const convert = (
    row: Record<string, string>,
    old: (typeof existing)[number] | undefined,
  ) => ({
    ...{ key: row.key!, amount: 0, notes: '' },
    ...old,
    ...(row.amount === undefined ? {} : { amount: Number(row.amount) }),
  });
  const input = [
    { key: 'a', amount: '4' },
    { key: 'b', amount: '8' },
  ];
  assert.deepEqual(
    planImport(
      existing,
      input,
      'upsert',
      (r) => r.key,
      (r) => r.key!,
      convert,
    ),
    {
      records: [
        { key: 'a', amount: 4, notes: 'preserved' },
        { key: 'b', amount: 8, notes: '' },
      ],
      added: 1,
      updated: 1,
      skipped: 0,
    },
  );
  assert.equal(
    planImport(
      existing,
      input,
      'skip',
      (r) => r.key,
      (r) => r.key!,
      convert,
    ).skipped,
    1,
  );
  assert.equal(
    planImport(
      existing,
      input,
      'append',
      (r) => r.key,
      (r) => r.key!,
      convert,
    ).added,
    2,
  );
  assert.throws(() =>
    planImport(
      existing,
      [input[0]!, input[0]!],
      'upsert',
      (r) => r.key,
      (r) => r.key!,
      convert,
    ),
  );
  assert.throws(() =>
    planImport(
      [...existing, ...existing],
      input,
      'upsert',
      (r) => r.key,
      (r) => r.key!,
      convert,
    ),
  );
  assert.equal(existing[0]!.amount, 2);
});

import {
  rectangular,
  mergeSelection,
  unmergeSelection,
  expandMergedSelection,
  conditionalColor,
  decodeConditionalRules,
} from './worksheet-model.ts';
test('worksheet expands existing small workbooks without losing cells and rejects destructive merges', () => {
  const cells = rectangular(
    [
      ['name', ''],
      ['', ''],
    ],
    60,
    26,
  );
  assert.equal(cells.length, 60);
  assert.equal(cells[0]?.length, 26);
  assert.equal(cells[0]?.[0], 'name');
  const area = regionOf([0, 0], [1, 1]),
    layout = mergeSelection(emptyLayout(), cells, area);
  assert.deepEqual(
    expandMergedSelection(regionOf([1, 1], [2, 2]), layout.merges ?? []),
    regionOf([0, 0], [2, 2]),
  );
  assert.throws(() => mergeSelection(layout, cells, regionOf([1, 1], [2, 2])));
  assert.throws(() =>
    mergeSelection(emptyLayout(), [['name', 'data']], regionOf([0, 0], [0, 1])),
  );
  assert.equal(decodeSheetLayout(layout, cells).merges?.length, 1);
  assert.deepEqual(unmergeSelection(layout, area).merges, []);
});
test('conditional rules validate thresholds and apply to calculated values', () => {
  const rule = {
    id: 'one',
    region: regionOf([0, 0], [2, 2]),
    operator: 'greater',
    value: '10',
    color: '#bbf7d0',
  };
  const rules = decodeConditionalRules([rule], 3, 3);
  assert.equal(conditionalColor(rules, 0, 0, 11), '#bbf7d0');
  assert.equal(conditionalColor(rules, 0, 0, '#ERROR!'), undefined);
  assert.equal(conditionalColor(rules, 2, 2, 10), undefined);
  assert.throws(() => decodeConditionalRules([{ ...rule, value: '' }], 3, 3));
});
test('formula extensions support comparisons, text, lazy IF, math and conditional aggregates', () => {
  assert.deepEqual(
    evaluateSheet([
      [
        '2',
        '5',
        '=IF(A1<B1,ROUND(2.345,2),1/0)',
        '=IFERROR(1/0,9)',
        '=LOG10(100)',
        '=CONCAT("A",A1,"B")',
        '=SUMIF(A1:B1,">2")',
        '=COUNTIF(A1:B1,">=2")',
        '=50%',
        '=MID("abcd",2,2)',
      ],
    ]),
    [['2', '5', 2.35, 9, 2, 'A2B', 5, 2, 0.5, 'bc']],
  );
});
import { collectRemoteRows, validateFacets } from './remote-source.ts';
test('remote export traverses every page, honors exclusions, validates facets and rejects inconsistent snapshots', async () => {
  const query = { pagination: { pageIndex: 3, pageSize: 2 } },
    controller = new AbortController();
  const pages = [
    { rows: [1, 2], total: 3 },
    { rows: [3], total: 3 },
  ];
  assert.deepEqual(
    await collectRemoteRows(
      async (q) => pages[q.pagination.pageIndex]!,
      query,
      {
        signal: controller.signal,
        cursor: false,
        getRowId: String,
        excludedIds: ['2'],
      },
    ),
    [1, 3],
  );
  await assert.rejects(() =>
    collectRemoteRows(async () => ({ rows: [1, 2], total: 4 }), query, {
      signal: controller.signal,
      cursor: false,
      getRowId: String,
    }),
  );
  assert.deepEqual(validateFacets({ status: [{ value: 'a', count: 3 }] }), {
    status: [{ value: 'a', count: 3 }],
  });
  assert.throws(() => validateFacets({ status: [{ value: 'a', count: -1 }] }));
});
import {
  commonProperties,
  propertyState,
  updateProperties,
} from './property-model.ts';
test('property grid identifies mixed values, dependencies and validates all objects before publishing', () => {
  const objects = [
    { amount: 1, enabled: true },
    { amount: 3, enabled: false },
  ];
  const describe = (o: (typeof objects)[number]) => [
    { id: 'enabled', type: 'boolean', value: o.enabled },
    {
      id: 'amount',
      type: 'number',
      value: o.amount,
      enabledWhen: { id: 'enabled', equals: true },
    },
  ];
  const common = commonProperties(objects.map(describe));
  assert.equal(common.find((p) => p.property.id === 'amount')?.mixed, true);
  assert.equal(common.find((p) => p.property.id === 'amount')?.readOnly, true);
  assert.equal(propertyState(describe(objects[1]!), 'amount').enabled, false);
  assert.throws(() =>
    updateProperties(
      objects,
      describe,
      'amount',
      4,
      (o, id, value) => ({ ...o, [id]: value }),
      () => {},
    ),
  );
  assert.equal(objects[0]?.amount, 1);
  assert.deepEqual(
    updateProperties(
      objects,
      describe,
      'enabled',
      true,
      (o, id, value) => ({ ...o, [id]: value }),
      () => {},
    ).map((o) => o.enabled),
    [true, true],
  );
});
import { applyGridChanges, rangeChanges, pasteGrid } from './grid-model.ts';
import { LazyTree } from './tree-source.ts';
test('batch grid applies all cells atomically and rejects out of bounds or read-only targets', () => {
  const rows = [
      { id: 'a', v: 1 },
      { id: 'b', v: 2 },
    ],
    cols = [
      {
        id: 'v',
        label: 'Value',
        read: (r: (typeof rows)[number]) => String(r.v),
        write: (r: (typeof rows)[number], value: string) => ({
          ...r,
          v: Number(value),
        }),
      },
    ];
  const ids = (r: (typeof rows)[number]) => r.id;
  assert.deepEqual(
    applyGridChanges(
      rows,
      cols,
      ids,
      rangeChanges(rows, cols, ids, [0, 0], [1, 0], '5'),
    ).map((r) => r.v),
    [5, 5],
  );
  assert.throws(() => pasteGrid(rows, cols, ids, [1, 0], '1\n2'));
  assert.throws(() =>
    applyGridChanges(
      rows,
      cols,
      ids,
      [{ rowId: 'a', columnId: 'v', value: 'bad' }],
      (r) => {
        if (!Number.isFinite(r.v)) throw new Error('bad');
        return r;
      },
    ),
  );
  assert.equal(rows[0]?.v, 1);
});
test('lazy tree deduplicates child requests, caches results, and rejects cyclic identities', async () => {
  let calls = 0;
  const tree = new LazyTree<string>(
    (v) => v,
    async (r) => {
      calls++;
      return r === 'root' ? ['child'] : ['root'];
    },
    ['root'],
  );
  await tree.expand('root');
  await tree.expand('root');
  assert.equal(calls, 1);
  assert.deepEqual(tree.get('root'), ['child']);
  await assert.rejects(() => tree.expand('child'));
  assert.equal(tree.get('child'), undefined);
});

import { streamRemoteRows } from './remote-source.ts';
import { writeTabularStream } from './stream-export.ts';
test('streamed export awaits sink backpressure, does not fetch next page early, and escapes CSV', async () => {
  const signal = new AbortController().signal;
  let loads = 0,
    closed = false;
  const chunks: string[] = [];
  const rows = streamRemoteRows(
    async (q) => {
      loads++;
      return {
        rows: q.pagination.pageIndex === 0 ? ['=1+1', 'a'] : ['b'],
        total: 3,
      };
    },
    { pagination: { pageIndex: 0, pageSize: 2 } },
    { signal, cursor: false, getRowId: String },
  );
  const sink = new WritableStream<Uint8Array>({
    async write(bytes) {
      const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
      if (text.includes('=1+1') || text.includes('"a"')) assert.equal(loads, 1);
      chunks.push(text);
    },
    close() {
      closed = true;
    },
  });
  assert.equal(
    await writeTabularStream(
      rows,
      [{ id: 'v', label: 'value', read: (v) => v }],
      'csv',
      sink,
      signal,
    ),
    3,
  );
  assert.equal(loads, 2);
  assert.equal(closed, true);
  assert.equal(chunks.join(''), encodeCSV(['value'], [['=1+1'], ['a'], ['b']]));
});
test('streamed export aborts a partially written sink on inconsistent snapshot and cancellation', async () => {
  const ctrl = new AbortController();
  let aborted = false,
    closed = false;
  const rows = streamRemoteRows(
    async () => ({ rows: ['a'], total: 2 }),
    { pagination: { pageIndex: 0, pageSize: 1 } },
    { signal: ctrl.signal, cursor: false, getRowId: String },
  );
  const sink = new WritableStream<Uint8Array>({
    write() {},
    abort() {
      aborted = true;
    },
    close() {
      closed = true;
    },
  });
  await assert.rejects(() =>
    writeTabularStream(
      rows,
      [{ id: 'a', label: 'A', read: (v) => v }],
      'json',
      sink,
      ctrl.signal,
    ),
  );
  assert.equal(aborted, true);
  assert.equal(closed, false);
  const cancellation = new AbortController();
  let writes = 0;
  const other = new WritableStream<Uint8Array>({
    write() {
      if (++writes === 2) cancellation.abort();
    },
  });
  await assert.rejects(() =>
    writeTabularStream(
      (async function* () {
        yield 1;
        yield 2;
      })(),
      [{ id: 'a', label: 'A', read: (v) => v }],
      'csv',
      other,
      cancellation.signal,
    ),
  );
  assert.equal(writes, 2);
});
test('saved table workspace includes query and refuses incompatible or malformed filters on restore', () => {
  const base = {
    id: 'v',
    name: 'Workspace',
    visibility: {},
    order: [],
    pinning: { left: [], right: [] },
    sizing: {},
    grouping: [],
    view: 'table',
  };
  const schema = {
    filters: [{ id: 'v', kind: 'number' as const }],
    sortableIds: ['v'],
  };
  const query = {
    search: 'test',
    sorting: [{ id: 'v', desc: true }],
    filters: [{ id: 'v', value: { kind: 'number', min: '۱', max: '2' } }],
    pageSize: 50,
  };
  assert.deepEqual(cleanView({ ...base, query }, ['v'], schema).query, {
    ...query,
    advanced: undefined,
    filters: [{ id: 'v', value: { kind: 'number', min: '1', max: '2' } }],
  });
  assert.throws(() =>
    cleanView(
      {
        ...base,
        query: {
          ...query,
          filters: [{ id: 'removed', value: { kind: 'text', value: 'x' } }],
        },
      },
      ['v'],
      schema,
    ),
  );
  assert.throws(() =>
    cleanView(
      {
        ...base,
        query: { ...query, sorting: [{ id: 'removed', desc: true }] },
      },
      ['v'],
      schema,
    ),
  );
  assert.equal(cleanView(base, ['v'], schema).query, undefined);
});

import { PropertyHistory, sameValue } from './property-model.ts';
test('property history commits only after publication, supports redo and rejects stale selections', () => {
  const history = new PropertyHistory<{ id: string; amount: number }>(),
    a = [{ id: 'a', amount: 1 }],
    b = [{ id: 'a', amount: 2 }];
  history.record(a, b);
  const undo = history.prepare('undo', b);
  assert.deepEqual(undo.values, a);
  assert.equal(history.can('undo', b), true);
  undo.finish();
  assert.equal(history.can('redo', a), true);
  const redo = history.prepare('redo', a);
  assert.deepEqual(redo.values, b);
  redo.finish();
  assert.throws(() => history.prepare('undo', [{ id: 'a', amount: 9 }]));
  assert.equal(sameValue(new Date(0), new Date(1)), false);
  assert.equal(sameValue(new Blob(['a']), new Blob(['b'])), false);
});

import { mergeGridScope, validateCellText } from './grid-model.ts';
test('batch page edits preserve unrelated records, reject stale or changed identities and validate typed editors', () => {
  const a = { id: 'a', amount: 1 },
    b = { id: 'b', amount: 2 },
    c = { id: 'c', amount: 3 };
  assert.deepEqual(
    mergeGridScope([a, b, c], [b], [{ ...b, amount: 8 }], (r) => r.id),
    [a, { ...b, amount: 8 }, c],
  );
  assert.throws(() =>
    mergeGridScope(
      [a, { ...b, amount: 5 }],
      [b],
      [{ ...b, amount: 8 }],
      (r) => r.id,
    ),
  );
  assert.throws(() => mergeGridScope([a, b], [b], [c], (r) => r.id));
  assert.doesNotThrow(() =>
    validateCellText({ label: 'Date', editor: 'date' }, '2024-02-29'),
  );
  assert.throws(() =>
    validateCellText({ label: 'Date', editor: 'date' }, '2023-02-29'),
  );
  assert.throws(() =>
    validateCellText({ label: 'Number', editor: 'number' }, 'NaN'),
  );
  assert.throws(() =>
    validateCellText({ label: 'Boolean', editor: 'boolean' }, 'yes'),
  );
});

import { gridColumns, gridRowRange } from '../ui/grid-layout.ts';
test('virtual card rows fit responsive width and cover every item without empty columns or duplicate records', () => {
  assert.equal(gridColumns(1200, 2, 260, 12), 2);
  assert.equal(gridColumns(240, 99, 260, 12), 1);
  assert.equal(gridColumns(850, 20, 260, 12), 3);
  for (const count of [0, 1, 2, 7, 1003])
    for (const width of [0, 260, 800, 1600]) {
      const columns = gridColumns(width, count, 260, 12),
        indices: number[] = [];
      for (let row = 0; row < Math.ceil(count / columns); row++) {
        const { start, end } = gridRowRange(row, columns, count);
        for (let i = start; i < end; i++) indices.push(i);
      }
      assert.deepEqual(
        indices,
        Array.from({ length: count }, (_, i) => i),
      );
    }
});

import {
  DelimitedParser,
  readDelimited,
  readJSONLines,
} from './delimited-import.ts';
test('delimited parser preserves escaped quotes, newlines and CRLF at every chunk boundary', () => {
  const text = '\uFEFFa;b\r\n"x;z";"line\r\n""quoted"""\r\n;\r\n"";last';
  const expected = [
    ['a', 'b'],
    ['x;z', 'line\r\n"quoted"'],
    ['', ''],
    ['', 'last'],
  ];
  for (let width = 1; width <= text.length; width++) {
    const parser = new DelimitedParser(';');
    const rows: string[][] = [];
    for (let i = 0; i < text.length; i += width)
      rows.push(...parser.push(text.slice(i, i + width)));
    rows.push(...parser.finish());
    assert.deepEqual(rows, expected);
  }
  const bad = new DelimitedParser();
  bad.push('"unclosed');
  assert.throws(() => bad.finish());
});
test('streaming text import decodes Unicode and supports cancellation and JSONL diagnostics', async () => {
  const rows: string[][] = [];
  for await (const r of readDelimited(new Blob(['a\tb\r\nسلام\t۱']), '\t'))
    rows.push(r);
  assert.deepEqual(rows, [
    ['a', 'b'],
    ['سلام', '۱'],
  ]);
  const records = [];
  for await (const r of readJSONLines(new Blob(['{"a":1}\n\n{"b":2}'])))
    records.push(r);
  assert.deepEqual(records, [{ a: 1 }, { b: 2 }]);
  const abort = new AbortController();
  abort.abort();
  await assert.rejects(async () => {
    for await (const r of readDelimited(
      new Blob(['x,y']),
      ',',
      'utf-8',
      abort.signal,
    ))
      void r;
  });
  await assert.rejects(async () => {
    for await (const r of readJSONLines(new Blob(['{"a":1}\n[]']))) void r;
  }, /line 2/);
});

import {
  createHttpPageLoader,
  parseRemoteRecord,
  remoteEndpoint,
  remoteFieldIds,
  remoteCellText,
  retryRemoteHttp,
  RemoteHttpError,
} from './http-page-source.ts';

test('remote prefetch shares an in-flight page with navigation without cancelling it', async () => {
  const pending = new Map<
    string,
    { resolve: (page: { rows: string[] }) => void; signal: AbortSignal }
  >();
  let loads = 0;
  const source = new RemoteSource<string, string>(
    (query, { signal }) => {
      loads++;
      return new Promise((resolve) => pending.set(query, { resolve, signal }));
    },
    { ttlMs: 10000, maxEntries: 3, retries: 0 },
  );
  const first = source.request('first');
  const duplicate = source.request('first');
  assert.equal(first, duplicate);
  assert.equal(loads, 1);
  const prefetch = source.prefetch('second');
  assert.equal(pending.get('first')!.signal.aborted, false);
  pending.get('first')!.resolve({ rows: ['first'] });
  assert.deepEqual(await first, { status: 'ready', page: { rows: ['first'] } });
  const navigation = source.request('second');
  assert.equal(navigation, prefetch);
  assert.equal(pending.get('second')!.signal.aborted, false);
  pending.get('second')!.resolve({ rows: ['second'] });
  assert.deepEqual(await navigation, {
    status: 'ready',
    page: { rows: ['second'] },
  });
  assert.deepEqual(await source.request('second'), {
    status: 'ready',
    page: { rows: ['second'] },
  });
  assert.equal(loads, 2);
});
test('remote prefetch is cancelled on query change and invalidation cannot cache stale results', async () => {
  const pending = new Map<
    string,
    { resolve: (page: { rows: string[] }) => void; signal: AbortSignal }
  >();
  let loads = 0;
  const source = new RemoteSource<string, string>(
    (query, { signal }) => {
      loads++;
      return new Promise((resolve) => pending.set(query, { resolve, signal }));
    },
    { ttlMs: 10000, maxEntries: 2, retries: 0 },
  );
  const speculative = source.prefetch('old');
  const active = source.request('new');
  assert.equal(pending.get('old')!.signal.aborted, true);
  pending.get('old')!.resolve({ rows: ['stale'] });
  assert.deepEqual(await speculative, { status: 'aborted' });
  const old = pending.get('new')!;
  source.invalidate();
  const fresh = source.request('new');
  assert.equal(old.signal.aborted, true);
  old.resolve({ rows: ['stale'] });
  assert.deepEqual(await active, { status: 'aborted' });
  pending.get('new')!.resolve({ rows: ['fresh'] });
  assert.deepEqual(await fresh, { status: 'ready', page: { rows: ['fresh'] } });
  assert.equal(loads, 3);
});
test('remote export propagates a snapshot token and rejects changed or missing snapshots', async () => {
  const query = { pagination: { pageIndex: 0, pageSize: 1 } },
    signal = new AbortController().signal,
    options = {
      signal,
      cursor: false,
      getRowId: String,
      requireSnapshot: true,
    };
  const observed: (string | undefined)[] = [];
  const rows: string[] = [];
  for await (const row of streamRemoteRows(
    async (q, ctx) => {
      observed.push(ctx.snapshot);
      return {
        rows: [String(q.pagination.pageIndex)],
        total: 2,
        snapshot: 'version-1',
      };
    },
    query,
    options,
  ))
    rows.push(row);
  assert.deepEqual(rows, ['0', '1']);
  assert.deepEqual(observed, [undefined, 'version-1']);
  await assert.rejects(async () => {
    for await (const _ of streamRemoteRows(
      async () => ({ rows: ['x'], total: 1 }),
      query,
      options,
    )) {
      /* must never yield */ assert.fail('Missing snapshot accepted');
    }
  }, /snapshot required/);
  await assert.rejects(async () => {
    for await (const _ of streamRemoteRows(
      async (q) => ({
        rows: [String(q.pagination.pageIndex)],
        total: 2,
        snapshot: String(q.pagination.pageIndex),
      }),
      query,
      options,
    )) {
    }
  }, /snapshot changed/);
});
test('HTTP page adapter validates endpoint, fields and response identities', async () => {
  assert.throws(() => remoteEndpoint('file:///etc/passwd'));
  assert.throws(() => remoteEndpoint('https://user:secret@example.com'));
  assert.throws(() => remoteFieldIds('a,a'));
  assert.throws(() => remoteFieldIds('__actions'));
  assert.deepEqual(remoteFieldIds('id,title'), ['id', 'title']);
  assert.equal(
    remoteCellText(parseRemoteRecord({ id: '1', nested: { a: 1 } }), 'nested'),
    '{"a":1}',
  );
  assert.equal(remoteCellText({ id: '1' }, 'toString'), '');
  assert.equal(retryRemoteHttp(new RemoteHttpError(503)), true);
  assert.equal(retryRemoteHttp(new RemoteHttpError(403)), false);
  const query = { pagination: { pageIndex: 0, pageSize: 2 } },
    signal = new AbortController().signal;
  const load = createHttpPageLoader('https://example.test/query', {
    parseRow: parseRemoteRecord,
    getRowId: (r) => r.id,
    fetcher: async () =>
      new Response(
        JSON.stringify({ rows: [{ id: '1' }, { id: '1' }], total: 2 }),
      ),
  });
  await assert.rejects(load(query, { signal }), /Duplicate/);
  const incomplete = createHttpPageLoader('https://example.test/query', {
    parseRow: parseRemoteRecord,
    getRowId: (r) => r.id,
    fetcher: async () =>
      new Response(JSON.stringify({ rows: [{ id: '1' }], total: 3 })),
  });
  await assert.rejects(incomplete(query, { signal }), /Incomplete offset page/);
});

import {
  subscribeRemoteInvalidation,
  type RemoteEventStatus,
  type EventConnection,
} from './remote-events.ts';
test('SSE invalidation coalesces event bursts, reconciles reconnect, and closes cleanly', async () => {
  const events = new EventTarget();
  let closed = 0,
    readyState = 0,
    invalidated = 0;
  const statuses: RemoteEventStatus[] = [];
  const connection: EventConnection = {
    get readyState() {
      return readyState;
    },
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    close() {
      closed++;
    },
  };
  const stop = subscribeRemoteInvalidation('https://example.test/events', {
    connect: () => connection,
    onStatus: (s) => statuses.push(s),
    onInvalidate: () => invalidated++,
    coalesceMs: 0,
  });
  readyState = 1;
  events.dispatchEvent(new Event('open'));
  events.dispatchEvent(new Event('invalidate'));
  events.dispatchEvent(new Event('invalidate'));
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(invalidated, 1);
  readyState = 0;
  events.dispatchEvent(new Event('error'));
  readyState = 1;
  events.dispatchEvent(new Event('open'));
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(invalidated, 2);
  assert.deepEqual(statuses, [
    'connecting',
    'connected',
    'reconnecting',
    'connected',
  ]);
  events.dispatchEvent(new Event('invalidate'));
  stop();
  stop();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(invalidated, 2);
  assert.equal(closed, 1);
});
