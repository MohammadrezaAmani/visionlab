export type Aggregate =
  | 'count'
  | 'sum'
  | 'average'
  | 'min'
  | 'max'
  | 'distinct'
  | 'weighted-average'
  | 'variance'
  | 'stddev';
export type PivotResult = {
  rowKeys: string[];
  columnKeys: string[];
  cells: Map<string, Map<string, number | null>>;
};
export function pivot<T>(
  data: readonly T[],
  rowBy: (row: T) => string,
  columnBy: (row: T) => string,
  measure: (row: T) => number | null,
  aggregate: Aggregate,
): PivotResult {
  const m: CubeMeasure<T> = { id: 'value', value: measure, aggregate };
  const cube = pivotCube(
    data,
    [{ id: 'row', value: rowBy }],
    [{ id: 'column', value: columnBy }],
    [m],
  );
  const rowKeys = cube.rows.map((r) => r.values[0]!),
    columnKeys = cube.columns.map((c) => c.values[0]!);
  return {
    rowKeys,
    columnKeys,
    cells: new Map(
      cube.rows.map((r) => [
        r.values[0]!,
        new Map(
          cube.columns.map((c) => [c.values[0]!, cube.value(r.id, c.id, m)]),
        ),
      ]),
    ),
  };
}

export type CubeMeasure<T> = {
  id: string;
  value: (row: T) => number | null;
  aggregate: Aggregate;
  weight?: (row: T) => number | null;
};
export type CubeDimension<T> = { id: string; value: (row: T) => string };
type Stats = {
  count: number;
  n: number;
  sum: number;
  min: number;
  max: number;
  mean: number;
  m2: number;
  distinct?: Set<number>;
  weight: number;
  weighted: number;
};
function fresh(): Stats {
  return {
    count: 0,
    n: 0,
    sum: 0,
    min: Infinity,
    max: -Infinity,
    mean: 0,
    m2: 0,
    weight: 0,
    weighted: 0,
  };
}
function accumulate(
  stats: Stats,
  value: number | null,
  kind: Aggregate,
  weight: number | null,
) {
  stats.count++;
  if (value === null || !Number.isFinite(value)) return;
  stats.n++;
  stats.sum += value;
  stats.min = Math.min(stats.min, value);
  stats.max = Math.max(stats.max, value);
  const delta = value - stats.mean;
  stats.mean += delta / stats.n;
  stats.m2 += delta * (value - stats.mean);
  if (kind === 'distinct') (stats.distinct ??= new Set()).add(value);
  if (
    kind === 'weighted-average' &&
    weight !== null &&
    Number.isFinite(weight) &&
    weight > 0
  ) {
    stats.weight += weight;
    stats.weighted += value * weight;
  }
}
function aggregateStats(
  stats: Stats | undefined,
  kind: Aggregate,
): number | null {
  if (kind === 'count') return stats?.count ?? 0;
  if (kind === 'distinct') return stats?.distinct?.size ?? 0;
  if (!stats?.n) return null;
  switch (kind) {
    case 'sum':
      return stats.sum;
    case 'average':
      return stats.mean;
    case 'min':
      return stats.min;
    case 'max':
      return stats.max;
    case 'weighted-average':
      return stats.weight ? stats.weighted / stats.weight : null;
    case 'variance':
      return Math.max(0, stats.m2 / stats.n);
    case 'stddev':
      return Math.sqrt(Math.max(0, stats.m2 / stats.n));
  }
}
export type PivotDisplay =
  'value' | 'percent-row' | 'percent-column' | 'percent-total';
/** Percentages use the same raw aggregate for the denominator, never displayed subtotal sums. */
export function pivotDisplay<T>(
  cube: {
    value: (
      r: string | null,
      c: string | null,
      m: CubeMeasure<T>,
    ) => number | null;
  },
  r: string | null,
  c: string | null,
  m: CubeMeasure<T>,
  mode: PivotDisplay,
): number | null {
  const value = cube.value(r, c, m);
  if (mode === 'value' || value === null) return value;
  const base =
    mode === 'percent-row'
      ? cube.value(r, null, m)
      : mode === 'percent-column'
        ? cube.value(null, c, m)
        : cube.value(null, null, m);
  return base === null || base === 0 ? null : value / base;
}
export type CubeKey = { id: string; values: string[] };
export function tupleKey<T>(
  row: T,
  dimensions: readonly CubeDimension<T>[],
): CubeKey {
  const values = dimensions.map((d) => d.value(row));
  return { id: JSON.stringify(values), values };
}
/** Accumulate raw records at every marginal; never average averages. Empty axes are legitimate totals. */
export function pivotCube<T>(
  data: readonly T[],
  rowDimensions: readonly CubeDimension<T>[],
  columnDimensions: readonly CubeDimension<T>[],
  measures: readonly CubeMeasure<T>[],
) {
  const rows = new Map<string, CubeKey>(),
    columns = new Map<string, CubeKey>();
  const grid = new Map<string, Map<string, Map<string, Stats>>>();
  const rowTotals = new Map<string, Map<string, Stats>>(),
    columnTotals = new Map<string, Map<string, Stats>>(),
    grandTotals = new Map<string, Stats>();
  function add(
    stats: Map<string, Stats>,
    measure: CubeMeasure<T>,
    value: number | null,
    weight: number | null,
  ) {
    let item = stats.get(measure.id);
    if (!item) {
      item = fresh();
      stats.set(measure.id, item);
    }
    accumulate(item, value, measure.aggregate, weight);
  }
  function getGroup(groups: Map<string, Map<string, Stats>>, id: string) {
    let group = groups.get(id);
    if (!group) {
      group = new Map();
      groups.set(id, group);
    }
    return group;
  }
  for (const record of data) {
    const row = tupleKey(record, rowDimensions),
      column = tupleKey(record, columnDimensions);
    rows.set(row.id, row);
    columns.set(column.id, column);
    let rowGroup = grid.get(row.id);
    if (!rowGroup) {
      rowGroup = new Map();
      grid.set(row.id, rowGroup);
    }
    const cell = getGroup(rowGroup, column.id),
      rowTotal = getGroup(rowTotals, row.id),
      columnTotal = getGroup(columnTotals, column.id);
    for (const measure of measures) {
      const value = measure.value(record),
        weight = measure.weight?.(record) ?? null;
      for (const target of [cell, rowTotal, columnTotal, grandTotals])
        add(target, measure, value, weight);
    }
  }
  return {
    rows: [...rows.values()],
    columns: [...columns.values()],
    value: (
      row: string | null,
      column: string | null,
      measure: CubeMeasure<T>,
    ) =>
      aggregateStats(
        (row === null
          ? column === null
            ? grandTotals
            : columnTotals.get(column)
          : column === null
            ? rowTotals.get(row)
            : grid.get(row)?.get(column)
        )?.get(measure.id),
        measure.aggregate,
      ),
  };
}

/** Prefix groups use the same raw records as leaves, never sums/averages of displayed totals. */
export function pivotHierarchy<T>(
  data: readonly T[],
  rowDimensions: readonly CubeDimension<T>[],
  columnDimensions: readonly CubeDimension<T>[],
  measures: readonly CubeMeasure<T>[],
) {
  const groups = new Map<string, Map<string, Stats>>();
  const rowKeys = new Map<string, CubeKey>(),
    columnKeys = new Map<string, CubeKey>();
  const prefixes = (values: string[]) =>
    Array.from({ length: values.length + 1 }, (_, i) => values.slice(0, i));
  for (const record of data) {
    const row = tupleKey(record, rowDimensions).values,
      column = tupleKey(record, columnDimensions).values;
    const observations = measures.map((m) => ({
      m,
      value: m.value(record),
      weight: m.weight?.(record) ?? null,
    }));
    for (const a of prefixes(row)) {
      const rid = JSON.stringify(a);
      if (a.length) rowKeys.set(rid, { id: rid, values: a });
      for (const b of prefixes(column)) {
        const cid = JSON.stringify(b);
        if (b.length) columnKeys.set(cid, { id: cid, values: b });
        const key = JSON.stringify([a, b]);
        let stats = groups.get(key);
        if (!stats) {
          stats = new Map();
          groups.set(key, stats);
        }
        for (const { m, value, weight } of observations) {
          let item = stats.get(m.id);
          if (!item) {
            item = fresh();
            stats.set(m.id, item);
          }
          accumulate(item, value, m.aggregate, weight);
        }
      }
    }
  }
  const keys = (map: Map<string, CubeKey>, length: number) =>
    length ? [...map.values()] : [{ id: '[]', values: [] }];
  return {
    rows: keys(rowKeys, rowDimensions.length),
    columns: keys(columnKeys, columnDimensions.length),
    value: (
      row: string | null,
      column: string | null,
      measure: CubeMeasure<T>,
    ) =>
      aggregateStats(
        groups
          .get(
            JSON.stringify([
              JSON.parse(row ?? '[]'),
              JSON.parse(column ?? '[]'),
            ]),
          )
          ?.get(measure.id),
        measure.aggregate,
      ),
  };
}
export function matchesPrefix(
  values: readonly string[],
  id: string | null,
): boolean {
  if (id === null) return true;
  const prefix = JSON.parse(id) as string[];
  return prefix.every((value, i) => values[i] === value);
}
export function sortHierarchy(
  keys: readonly CubeKey[],
  compare: (a: CubeKey, b: CubeKey) => number,
): CubeKey[] {
  const children = new Map<string, CubeKey[]>();
  for (const key of keys) {
    const parent = JSON.stringify(key.values.slice(0, -1)),
      siblings = children.get(parent) ?? [];
    siblings.push(key);
    children.set(parent, siblings);
  }
  if (keys.length === 1 && !keys[0]!.values.length) return [...keys];
  const result: CubeKey[] = [];
  function visit(parent: string) {
    for (const key of (children.get(parent) ?? []).sort(compare)) {
      visit(key.id);
      result.push(key);
    }
  }
  visit('[]');
  return result;
}
