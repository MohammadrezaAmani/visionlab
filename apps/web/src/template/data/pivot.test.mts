import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pivot } from './pivot.ts';
test('pivot keeps null separate from zero and avoids string key collisions', () => {
  const rows = [
    { r: 'a|b', c: 'c', v: 0 },
    { r: 'a|b', c: 'c', v: 4 },
    { r: 'a', c: 'b|c', v: null },
  ];
  const result = pivot(
    rows,
    (x) => x.r,
    (x) => x.c,
    (x) => x.v,
    'average',
  );
  assert.equal(result.cells.get('a|b')?.get('c'), 2);
  assert.equal(result.cells.get('a')?.get('b|c'), null);
  assert.equal(result.cells.get('a')?.get('c'), null);
  assert.equal(
    pivot(
      rows,
      (x) => x.r,
      (x) => x.c,
      (x) => x.v,
      'count',
    )
      .cells.get('a')
      ?.get('b|c'),
    1,
  );
});
import { pivotCube, tupleKey } from './pivot.ts';
test('multi-dimensional pivot computes marginal totals from source records, not averages of averages', () => {
  const data = [
    { region: 'a', group: 'x', type: 'c', v: 2 },
    { region: 'a', group: 'x', type: 'c', v: 4 },
    { region: 'a', group: 'y', type: 'd', v: 12 },
    { region: 'b', group: 'x', type: 'c', v: null },
  ];
  const dimensions = [
    { id: 'region', value: (r: (typeof data)[number]) => r.region },
    { id: 'group', value: (r: (typeof data)[number]) => r.group },
  ];
  const cols = [{ id: 'type', value: (r: (typeof data)[number]) => r.type }];
  const avg = {
      id: 'avg',
      aggregate: 'average' as const,
      value: (r: (typeof data)[number]) => r.v,
    },
    count = { ...avg, id: 'count', aggregate: 'count' as const };
  const cube = pivotCube(data, dimensions, cols, [avg, count]);
  assert.equal(cube.rows.length, 3);
  assert.equal(cube.value(null, null, avg), 6);
  assert.equal(cube.value(null, null, count), 4);
  assert.equal(cube.value(tupleKey(data[0]!, dimensions).id, null, avg), 3);
  assert.equal(cube.value(null, tupleKey(data[0]!, cols).id, avg), 3);
  assert.equal(cube.value(tupleKey(data[3]!, dimensions).id, null, avg), null);
});
import { pivotHierarchy, sortHierarchy, matchesPrefix } from './pivot.ts';
test('hierarchical pivot calculates nested subtotals on both axes from source values', () => {
  const data = [
    { r: 'A', g: 'x', c: 'X', v: 2 },
    { r: 'A', g: 'x', c: 'X', v: 4 },
    { r: 'A', g: 'y', c: 'Y', v: 12 },
    { r: 'B', g: 'z', c: 'X', v: 3 },
  ];
  const dim = (id: 'r' | 'g' | 'c') => ({
    id,
    value: (row: (typeof data)[number]) => row[id],
  });
  const avg = {
    id: 'avg',
    aggregate: 'average' as const,
    value: (row: (typeof data)[number]) => row.v,
  };
  const cube = pivotHierarchy(data, [dim('r'), dim('g')], [dim('c')], [avg]);
  assert.equal(cube.value('["A"]', null, avg), 6);
  assert.equal(cube.value('["A"]', '["X"]', avg), 3);
  assert.deepEqual(
    sortHierarchy(cube.rows, (a, b) => a.id.localeCompare(b.id)).map(
      (x) => x.values,
    ),
    [['A', 'x'], ['A', 'y'], ['A'], ['B', 'z'], ['B']],
  );
  assert.equal(matchesPrefix(['A', 'x'], '["A"]'), true);
});

import { pivotDisplay } from './pivot.ts';
test('pivot population statistics, distinct counts and weighted averages use raw observations at all levels', () => {
  const data = [
    { g: 'a', sub: 'x', v: 10, w: 1 },
    { g: 'a', sub: 'x', v: 10, w: 2 },
    { g: 'a', sub: 'y', v: 40, w: 3 },
    { g: 'b', sub: 'z', v: 100, w: 0 },
    { g: 'b', sub: 'z', v: null, w: 8 },
  ];
  const dims = [
    { id: 'g', value: (r: (typeof data)[number]) => r.g },
    { id: 'sub', value: (r: (typeof data)[number]) => r.sub },
  ];
  const make = (aggregate: import('./pivot.ts').Aggregate) => ({
    id: aggregate,
    aggregate,
    value: (r: (typeof data)[number]) => r.v,
    weight: (r: (typeof data)[number]) => r.w,
  });
  const distinct = make('distinct'),
    weighted = make('weighted-average'),
    variance = make('variance'),
    std = make('stddev'),
    sum = make('sum');
  const cube = pivotHierarchy(
    data,
    dims,
    [],
    [distinct, weighted, variance, std, sum],
  );
  assert.equal(cube.value('["a"]', null, distinct), 2);
  assert.equal(cube.value(null, null, distinct), 3);
  assert.equal(cube.value(null, null, weighted), 25);
  assert.equal(cube.value('["b"]', null, weighted), null);
  assert.ok(Math.abs(cube.value('["a"]', null, variance)! - 200) < 1e-9);
  assert.ok(Math.abs(cube.value('["a"]', null, std)! - Math.sqrt(200)) < 1e-9);
  assert.equal(
    pivotDisplay(cube, '["a"]', null, sum, 'percent-total'),
    60 / 160,
  );
  assert.equal(pivotDisplay(cube, '["a","x"]', null, sum, 'percent-row'), 1);
});
