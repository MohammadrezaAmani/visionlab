import { shiftFormula, type CellResult } from './sheet-formula.ts';
export type Point = [row: number, column: number];
export type Region = { r0: number; r1: number; c0: number; c1: number };
export type CellFormat = {
  bold?: boolean;
  italic?: boolean;
  align?: 'left' | 'center' | 'right';
  number?: 'general' | 'number' | 'percent';
  decimals?: number;
};
export type ConditionalRule = {
  id: string;
  region: Region;
  operator: 'greater' | 'less' | 'equal' | 'contains' | 'empty';
  value: string;
  color: string;
};
export type SheetLayout = {
  merges?: Region[];
  rules?: ConditionalRule[];
  freezeRows: number;
  freezeColumns: number;
  rowSizes: Record<string, number>;
  columnSizes: Record<string, number>;
  formats: Record<string, CellFormat>;
};
export const emptyLayout = (): SheetLayout => ({
  merges: [],
  rules: [],
  freezeRows: 0,
  freezeColumns: 0,
  rowSizes: {},
  columnSizes: {},
  formats: {},
});
export const regionOf = (a: Point, b: Point): Region => ({
  r0: Math.min(a[0], b[0]),
  r1: Math.max(a[0], b[0]),
  c0: Math.min(a[1], b[1]),
  c1: Math.max(a[1], b[1]),
});
export const within = (r: number, c: number, region: Region) =>
  r >= region.r0 && r <= region.r1 && c >= region.c0 && c <= region.c1;
export const dimensions = (matrix: readonly (readonly string[])[]) => ({
  rows: Math.max(1, matrix.length),
  columns: matrix.reduce((n, row) => Math.max(n, row.length), 1),
});
export function rectangular(
  matrix: readonly (readonly string[])[],
  minimumRows = 1,
  minimumColumns = 1,
): string[][] {
  const size = dimensions(matrix);
  return Array.from({ length: Math.max(size.rows, minimumRows) }, (_, r) =>
    Array.from(
      { length: Math.max(size.columns, minimumColumns) },
      (_, c) => matrix[r]?.[c] ?? '',
    ),
  );
}
export function pasteCells(
  matrix: string[][],
  at: Point,
  cells: readonly (readonly string[])[],
): string[][] {
  if (!cells.length || !cells.some((r) => r.length)) return matrix;
  const size = dimensions(matrix),
    height = Math.max(size.rows, at[0] + cells.length),
    width = Math.max(
      size.columns,
      at[1] + cells.reduce((n, r) => Math.max(n, r.length), 0),
    );
  return Array.from({ length: height }, (_, r) =>
    Array.from(
      { length: width },
      (_, c) => cells[r - at[0]]?.[c - at[1]] ?? matrix[r]?.[c] ?? '',
    ),
  );
}
export function clearCells(matrix: string[][], region: Region): string[][] {
  return matrix.map((row, r) =>
    r < region.r0 || r > region.r1
      ? row
      : row.map((value, c) => (within(r, c, region) ? '' : value)),
  );
}
export function fillCells(
  matrix: string[][],
  region: Region,
  axis: 'down' | 'right',
): string[][] {
  return matrix.map((row, r) =>
    r < region.r0 || r > region.r1
      ? row
      : row.map((value, c) => {
          if (!within(r, c, region)) return value;
          const sourceRow = axis === 'down' ? region.r0 : r,
            sourceColumn = axis === 'right' ? region.c0 : c;
          return shiftFormula(
            matrix[sourceRow]?.[sourceColumn] ?? '',
            r - sourceRow,
            c - sourceColumn,
          );
        }),
  );
}
export function offsets(
  count: number,
  base: number,
  sizes: Readonly<Record<string, number>>,
): number[] {
  const result = [0];
  for (let i = 0; i < count; i++)
    result.push(result[i]! + (sizes[String(i)] ?? base));
  return result;
}
/** Index of the interval containing a position. No linear scan through off-screen cells. */
function interval(points: readonly number[], position: number) {
  let lo = 0,
    hi = points.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (points[mid]! <= position) lo = mid;
    else hi = mid - 1;
  }
  return Math.min(points.length - 2, lo);
}
export function fitFrozen(
  points: readonly number[],
  requested: number,
  available: number,
): number {
  const limit = Math.min(points.length - 2, Math.max(0, requested));
  return Math.max(
    0,
    Math.min(limit, interval(points, Math.max(0, available - 48))),
  );
}
export function visibleIndices(
  points: readonly number[],
  scroll: number,
  viewport: number,
  frozen = 0,
  overscan = 2,
): number[] {
  const count = points.length - 1;
  if (count <= 0) return [];
  const start = Math.max(
      frozen,
      interval(points, Math.max(0, scroll + points[frozen]!)) - overscan,
    ),
    end = Math.min(
      count - 1,
      interval(points, Math.max(0, scroll + viewport)) + overscan,
    );
  const result = Array.from({ length: frozen }, (_, i) => i);
  for (let i = start; i <= end; i++) result.push(i);
  return result;
}
export function revealOffset(
  points: readonly number[],
  index: number,
  current: number,
  viewport: number,
  frozen: number,
): number {
  if (index < frozen) return current;
  const from = points[index]!,
    to = points[index + 1]!,
    frozenSize = points[frozen]!;
  if (from < current + frozenSize) return Math.max(0, from - frozenSize);
  if (to > current + viewport) return Math.max(0, to - viewport);
  return current;
}
export function applyFormat(
  layout: SheetLayout,
  region: Region,
  change: CellFormat,
): SheetLayout {
  const formats = { ...layout.formats };
  for (let r = region.r0; r <= region.r1; r++)
    for (let c = region.c0; c <= region.c1; c++) {
      const id = `${r}:${c}`,
        format = { ...formats[id], ...change };
      formats[id] = format;
    }
  return { ...layout, formats };
}
export function displayCell(
  value: CellResult,
  format: CellFormat | undefined,
  locale: string,
): string {
  if (!format?.number || format.number === 'general') return String(value);
  if (
    typeof value !== 'number' &&
    (typeof value !== 'string' ||
      !value.trim() ||
      !/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(value.trim()))
  )
    return String(value);
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  const decimals = format.decimals ?? 2;
  return new Intl.NumberFormat(locale, {
    style: format.number === 'percent' ? 'percent' : 'decimal',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(n);
}
export function decodeSheetLayout(
  value: unknown,
  matrix: readonly (readonly string[])[],
): SheetLayout {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid worksheet layout');
  const raw = value as Record<string, unknown>,
    size = dimensions(matrix);
  const count = (key: string, max: number) => {
    const v = raw[key] ?? 0;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > max)
      throw new Error('Invalid frozen pane');
    return v;
  };
  const sizes = (key: string, max: number, min: number, upper: number) => {
    const v = raw[key] ?? {};
    if (!v || typeof v !== 'object' || Array.isArray(v))
      throw new Error('Invalid worksheet sizes');
    const result: Record<string, number> = {};
    for (const [i, n] of Object.entries(v)) {
      if (
        !/^\d+$/.test(i) ||
        Number(i) >= max ||
        typeof n !== 'number' ||
        !Number.isFinite(n) ||
        n < min ||
        n > upper
      )
        throw new Error('Invalid worksheet size');
      result[i] = n;
    }
    return result;
  };
  const rawFormats = raw.formats ?? {};
  if (
    !rawFormats ||
    typeof rawFormats !== 'object' ||
    Array.isArray(rawFormats)
  )
    throw new Error('Invalid cell formats');
  const formats: Record<string, CellFormat> = {};
  for (const [id, format] of Object.entries(rawFormats)) {
    const p = /^(\d+):(\d+)$/.exec(id);
    if (
      !p ||
      Number(p[1]) >= size.rows ||
      Number(p[2]) >= size.columns ||
      !format ||
      typeof format !== 'object' ||
      Array.isArray(format)
    )
      throw new Error('Invalid cell format');
    const f = format as CellFormat;
    if (
      (f.bold !== undefined && typeof f.bold !== 'boolean') ||
      (f.italic !== undefined && typeof f.italic !== 'boolean') ||
      (f.align !== undefined &&
        !['left', 'center', 'right'].includes(f.align)) ||
      (f.number !== undefined &&
        !['general', 'number', 'percent'].includes(f.number)) ||
      (f.decimals !== undefined &&
        (!Number.isInteger(f.decimals) || f.decimals < 0 || f.decimals > 12))
    )
      throw new Error('Invalid cell format');
    formats[id] = {
      bold: f.bold,
      italic: f.italic,
      align: f.align,
      number: f.number,
      decimals: f.decimals,
    };
  }
  const merges = decodeMerges(raw.merges ?? [], size.rows, size.columns);
  for (const merge of merges)
    for (let r = merge.r0; r <= merge.r1; r++)
      for (let c = merge.c0; c <= merge.c1; c++)
        if ((r !== merge.r0 || c !== merge.c0) && matrix[r]?.[c])
          throw new Error('Merged region contains a non-anchor value');
  const rules = decodeConditionalRules(
    raw.rules ?? [],
    size.rows,
    size.columns,
  );
  return {
    merges,
    rules,
    freezeRows: count('freezeRows', size.rows - 1),
    freezeColumns: count('freezeColumns', size.columns - 1),
    rowSizes: sizes('rowSizes', size.rows, 28, 400),
    columnSizes: sizes('columnSizes', size.columns, 72, 900),
    formats,
  };
}

export function intersects(a: Region, b: Region): boolean {
  return a.r0 <= b.r1 && a.r1 >= b.r0 && a.c0 <= b.c1 && a.c1 >= b.c0;
}
export function containsRegion(a: Region, b: Region): boolean {
  return a.r0 <= b.r0 && a.r1 >= b.r1 && a.c0 <= b.c0 && a.c1 >= b.c1;
}
export function validRegion(
  value: unknown,
  rows: number,
  columns: number,
): value is Region {
  if (!value || typeof value !== 'object') return false;
  const r = value as Region;
  return (
    [r.r0, r.r1, r.c0, r.c1].every(Number.isSafeInteger) &&
    r.r0 >= 0 &&
    r.c0 >= 0 &&
    r.r0 <= r.r1 &&
    r.c0 <= r.c1 &&
    r.r1 < rows &&
    r.c1 < columns
  );
}
export function decodeMerges(
  value: unknown,
  rows: number,
  columns: number,
): Region[] {
  if (!Array.isArray(value)) throw new Error('Invalid merged ranges');
  const result: Region[] = [];
  for (const r of value) {
    if (
      !validRegion(r, rows, columns) ||
      (r.r0 === r.r1 && r.c0 === r.c1) ||
      result.some((other) => intersects(other, r))
    )
      throw new Error('Invalid or overlapping merged ranges');
    result.push({ ...r });
  }
  return result;
}
export function mergeSelection(
  layout: SheetLayout,
  matrix: string[][],
  region: Region,
): SheetLayout {
  const { rows, columns } = dimensions(matrix);
  if (
    !validRegion(region, rows, columns) ||
    (region.r0 === region.r1 && region.c0 === region.c1)
  )
    throw new Error('Select multiple cells');
  if (layout.merges?.some((r) => intersects(r, region)))
    throw new Error('Unmerge the existing cells first');
  if (
    (region.r0 < layout.freezeRows && region.r1 >= layout.freezeRows) ||
    (region.c0 < layout.freezeColumns && region.c1 >= layout.freezeColumns)
  )
    throw new Error('Merge cannot cross a frozen pane');
  for (let r = region.r0; r <= region.r1; r++)
    for (let c = region.c0; c <= region.c1; c++)
      if ((r !== region.r0 || c !== region.c0) && matrix[r]?.[c])
        throw new Error(
          'Merge would discard data; clear non-anchor cells first',
        );
  return { ...layout, merges: [...(layout.merges ?? []), region] };
}
export function unmergeSelection(
  layout: SheetLayout,
  region: Region,
): SheetLayout {
  return {
    ...layout,
    merges: (layout.merges ?? []).filter((r) => !intersects(r, region)),
  };
}
export function expandMergedSelection(
  region: Region,
  merges: readonly Region[],
): Region {
  let next = { ...region },
    changed = true;
  while (changed) {
    changed = false;
    for (const m of merges)
      if (intersects(next, m) && !containsRegion(next, m)) {
        next = {
          r0: Math.min(next.r0, m.r0),
          r1: Math.max(next.r1, m.r1),
          c0: Math.min(next.c0, m.c0),
          c1: Math.max(next.c1, m.c1),
        };
        changed = true;
      }
  }
  return next;
}
export function decodeConditionalRules(
  value: unknown,
  rows: number,
  columns: number,
): ConditionalRule[] {
  if (!Array.isArray(value)) throw new Error('Invalid conditional formats');
  const ids = new Set<string>();
  return value.map((v) => {
    if (
      !v ||
      typeof v !== 'object' ||
      typeof v.id !== 'string' ||
      !v.id ||
      ids.has(v.id) ||
      !validRegion(v.region, rows, columns) ||
      !['greater', 'less', 'equal', 'contains', 'empty'].includes(v.operator) ||
      typeof v.value !== 'string' ||
      !/^#[0-9a-f]{6}$/i.test(v.color)
    )
      throw new Error('Invalid conditional format');
    if (
      (v.operator === 'greater' || v.operator === 'less') &&
      (!v.value.trim() || !Number.isFinite(Number(v.value)))
    )
      throw new Error('Invalid numeric threshold');
    if (v.operator === 'contains' && !v.value)
      throw new Error('Empty search value');
    ids.add(v.id);
    return {
      id: v.id,
      region: { ...v.region },
      operator: v.operator,
      value: v.value,
      color: v.color,
    };
  });
}
export function conditionalColor(
  rules: readonly ConditionalRule[],
  r: number,
  c: number,
  value: CellResult,
): string | undefined {
  for (const rule of rules) {
    if (!within(r, c, rule.region)) continue;
    const text = String(value),
      n = text.trim() ? Number(text) : NaN,
      target = Number(rule.value);
    const match =
      rule.operator === 'empty'
        ? text === ''
        : rule.operator === 'contains'
          ? text.toLocaleLowerCase().includes(rule.value.toLocaleLowerCase())
          : rule.operator === 'equal'
            ? text === rule.value
            : !Number.isNaN(n) &&
              (rule.operator === 'greater' ? n > target : n < target);
    if (match) return rule.color;
  }
  return undefined;
}
