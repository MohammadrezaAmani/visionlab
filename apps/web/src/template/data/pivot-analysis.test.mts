import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createDerivedMeasure,
  calculateMeasure,
  groupDimension,
  filterPivotRows,
  siblingAnalysis,
  validGrouping,
  validValueFilter,
} from './pivot-analysis.ts';
import { pivotHierarchy, sortHierarchy } from './pivot.ts';
test('calculated measures use aggregated values with stable bindings, not row formulas', () => {
  const data = [
    { r: 'a', sales: 100, units: 2 },
    { r: 'a', sales: 50, units: 1 },
    { r: 'b', sales: 200, units: 10 },
  ];
  const measures = [
    {
      id: 'sales',
      aggregate: 'sum' as const,
      value: (r: (typeof data)[number]) => r.sales,
    },
    {
      id: 'units',
      aggregate: 'sum' as const,
      value: (r: (typeof data)[number]) => r.units,
    },
  ];
  const cube = pivotHierarchy(
    data,
    [{ id: 'r', value: (r) => r.r }],
    [],
    measures,
  );
  const derived = createDerivedMeasure(
    'd',
    'Price',
    'IF(M2 == 0, null, M1 / M2)',
    { M1: 'sales', M2: 'units', M3: 'unused' },
  );
  assert.deepEqual(Object.keys(derived.bindings), ['M2', 'M1']);
  const value = (row: string | null) =>
    calculateMeasure(derived, (id) =>
      cube.value(
        row,
        null,
        measures.find((m) => m.id === id)!,
      ),
    ).value;
  assert.equal(value('["a"]'), 50);
  assert.equal(value('["b"]'), 20);
  assert.equal(value(null), 350 / 13);
  assert.throws(
    () => createDerivedMeasure('d', 'Price', 'M3 / M4', { M3: 'sales' }),
    /Unknown variable/,
  );
  assert.match(calculateMeasure(derived, () => null).error!, /number/);
  assert.throws(
    () =>
      createDerivedMeasure('d', 'Broken', 'IF(true,M1,BOGUS(2))', {
        M1: 'sales',
      }),
    /Unknown function/,
  );
  assert.throws(
    () => createDerivedMeasure('d', 'Broken', 'ROUND(M1)', { M1: 'sales' }),
    /argument count/,
  );
});
test('grouping validates ISO dates and numerical bin boundaries', () => {
  assert.equal(groupDimension('2024-02-29', { kind: 'quarter' }), '2024-Q1');
  assert.equal(groupDimension('2023-02-29', { kind: 'month' }), 'Invalid date');
  assert.equal(groupDimension('2026-12-01', { kind: 'year' }), '2026');
  assert.equal(
    groupDimension('0.3', { kind: 'bin', width: 0.1, origin: 0 }),
    '[0.3, 0.4)',
  );
  assert.equal(
    groupDimension('-0.01', { kind: 'bin', width: 1, origin: 0 }),
    '[-1, 0)',
  );
  assert.equal(
    groupDimension('foo', { kind: 'bin', width: 10, origin: 0 }),
    'Invalid number',
  );
  assert.equal(groupDimension('', { kind: 'year' }), '');
  assert.equal(validGrouping({ kind: 'bin', width: 0, origin: 0 }), false);
});
test('value filters select leaves and rebuild raw totals without counting subtotals twice', () => {
  const data = [
    { r: 'A', g: 'x', v: 10 },
    { r: 'A', g: 'x', v: 20 },
    { r: 'A', g: 'y', v: 40 },
    { r: 'B', g: 'x', v: 35 },
    { r: 'B', g: 'y', v: 1 },
  ];
  const dims = [
      { id: 'r', value: (r: (typeof data)[number]) => r.r },
      { id: 'g', value: (r: (typeof data)[number]) => r.g },
    ],
    m = {
      id: 'sum',
      aggregate: 'sum' as const,
      value: (r: (typeof data)[number]) => r.v,
    };
  const initial = pivotHierarchy(data, dims, [], [m]);
  const selected = filterPivotRows(
    data,
    dims,
    initial.rows,
    (id) => initial.value(id, null, m),
    { measure: 'sum', direction: 'top', top: 2, min: 20 },
  );
  assert.deepEqual(
    selected.map((r) => r.v),
    [40, 35],
  );
  const result = pivotHierarchy(selected, dims, [], [m]);
  assert.equal(result.value(null, null, m), 75);
  assert.equal(
    validValueFilter({ measure: 'sum', direction: 'top', min: 5, max: 4 }),
    false,
  );
});
test('sibling running totals and competition ranks exclude subtotals, missing values and other parents', () => {
  const keys = [
    '["a","x"]',
    '["a","y"]',
    '["a","z"]',
    '["a"]',
    '["b","x"]',
    '["b","y"]',
    '["b"]',
  ].map((id) => ({ id, values: JSON.parse(id) as string[] }));
  const vals = new Map([
    [keys[0]!.id, 3],
    [keys[1]!.id, 3],
    [keys[2]!.id, 1],
    [keys[3]!.id, 7],
    [keys[4]!.id, 100],
    [keys[6]!.id, 100],
  ]);
  const order = sortHierarchy(keys, (a, b) => a.id.localeCompare(b.id));
  const rank = siblingAnalysis(order, 2, (id) => vals.get(id) ?? null, 'rank'),
    running = siblingAnalysis(
      order,
      2,
      (id) => vals.get(id) ?? null,
      'running',
    );
  assert.deepEqual(
    keys.map((k) => rank.get(k.id) ?? null),
    [1, 1, 3, null, 1, null, null],
  );
  assert.deepEqual(
    keys.map((k) => running.get(k.id) ?? null),
    [3, 6, 7, null, 100, null, null],
  );
});
import {
  decodePivotConfiguration,
  type PivotConfiguration,
} from './pivot-analysis.ts';
test('pivot settings round trip, reject incompatible axes, dependencies and legacy source order', () => {
  const dims = [{ id: 'r' }, { id: 'due', kind: 'date' as const }],
    sources = ['amount', 'weight'];
  const config: PivotConfiguration = {
    version: 1,
    measureOrder: sources,
    rowIds: ['r'],
    columnIds: ['due'],
    configs: [
      { key: 'm', measure: 'amount', aggregate: 'sum', display: 'running' },
    ],
    computed: [{ id: 'custom', label: 'Custom', formula: '=A1' }],
    derived: [createDerivedMeasure('d', 'Double', 'M1*2', { M1: 'm' })],
    groupings: { due: { kind: 'month' } },
    fieldFilters: { r: ['a'] },
    valueFilter: { measure: 'd', direction: 'top', top: 2 },
    subtotals: true,
    sort: 'desc',
  };
  const decode = (v: unknown, ms = sources) =>
    decodePivotConfiguration(v, dims, ms, (formula) => formula === '=A1');
  const restored = decode(JSON.parse(JSON.stringify(config)));
  assert.deepEqual(
    JSON.parse(JSON.stringify(restored)),
    JSON.parse(JSON.stringify(config)),
  );
  assert.throws(() => decode({ ...config, columnIds: ['r'] }), /axes/);
  assert.throws(() => decode({ ...config, configs: [] }), /dependency/);
  assert.throws(() => decode(config, [...sources].reverse()), /order/);
  assert.throws(
    () => decode({ ...config, groupings: { r: { kind: 'month' } } }),
    /grouping/,
  );
  assert.throws(
    () =>
      decode({
        ...config,
        valueFilter: { measure: 'd', direction: 'top', top: '2' },
      }),
    /bound/,
  );
});

import {
  visiblePivotRows,
  decodePivotFormats,
  pivotTone,
} from './pivot-analysis.ts';
test('collapsed rows retain their marginal without affecting unrelated branches', () => {
  const keys = [
    '["a","x","1"]',
    '["a","x"]',
    '["a","y"]',
    '["a"]',
    '["b","x"]',
    '["b"]',
  ].map((id) => ({ id, values: JSON.parse(id) as string[] }));
  assert.deepEqual(
    visiblePivotRows(keys, new Set(['["a"]'])).map((k) => k.id),
    ['["a"]', '["b","x"]', '["b"]'],
  );
  assert.deepEqual(
    visiblePivotRows(keys, new Set(['["a","x"]'])).map((k) => k.id),
    keys.slice(1).map((k) => k.id),
  );
  assert.equal(keys.length, 6);
});
test('pivot conditional formatting is scoped, ordered and excludes missing values', () => {
  const rules = decodePivotFormats(
    [
      {
        id: '1',
        measure: 'm',
        operator: 'gte',
        threshold: 10,
        tone: 'positive',
      },
      { id: '2', measure: 'm', operator: 'gt', threshold: 0, tone: 'warning' },
    ],
    ['m'],
  );
  assert.equal(pivotTone(rules, 'm', 10), 'positive');
  assert.equal(pivotTone(rules, 'm', 2), 'warning');
  assert.equal(pivotTone(rules, 'm', null), undefined);
  assert.equal(pivotTone(rules, 'other', 50), undefined);
  assert.throws(() => decodePivotFormats(rules, ['other']), /Invalid/);
  assert.throws(
    () => decodePivotFormats([...rules, rules[0]], ['m']),
    /Duplicate/,
  );
});
