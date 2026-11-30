import {
  validateExpression,
  evaluateExpression,
} from '../forms/expression-model.ts';
import { parseStamp } from '../forms/calendar-model.ts';
import {
  tupleKey,
  type CubeDimension,
  type CubeKey,
  type CubeMeasure,
} from './pivot.ts';

export type DimensionGrouping =
  | { kind: 'identity' }
  | { kind: 'year' | 'quarter' | 'month' }
  | { kind: 'bin'; width: number; origin: number };
export function validGrouping(value: unknown): value is DimensionGrouping {
  if (!value || typeof value !== 'object') return false;
  const g = value as Partial<{ kind: string; width: number; origin: number }>;
  return (
    g.kind === 'identity' ||
    g.kind === 'year' ||
    g.kind === 'quarter' ||
    g.kind === 'month' ||
    (g.kind === 'bin' &&
      typeof g.width === 'number' &&
      Number.isFinite(g.width) &&
      g.width > 0 &&
      typeof g.origin === 'number' &&
      Number.isFinite(g.origin))
  );
}
export function groupDimension(
  value: string,
  grouping: DimensionGrouping,
): string {
  if (grouping.kind === 'identity' || value === '') return value;
  if (!validGrouping(grouping)) throw new Error('Invalid dimension grouping');
  if (grouping.kind === 'bin') {
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim()))
      return 'Invalid number';
    const n = Number(value),
      q = (n - grouping.origin) / grouping.width;
    if (!Number.isFinite(q) || !Number.isSafeInteger(Math.floor(q)))
      return 'Invalid number';
    // Correct only representation error immediately adjacent to an integer boundary.
    const near = Math.round(q),
      index =
        Math.abs(q - near) <=
        Math.min(1e-9, Number.EPSILON * Math.max(1, Math.abs(q)) * 4)
          ? near
          : Math.floor(q);
    const start = grouping.origin + index * grouping.width,
      end = start + grouping.width;
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start)
      return 'Invalid number';
    const fmt = (v: number) => String(Number(v.toPrecision(15)));
    return `[${fmt(start)}, ${fmt(end)})`;
  }
  if (!parseStamp(value)) return 'Invalid date';
  const year = value.slice(0, 4),
    month = value.slice(5, 7);
  return grouping.kind === 'year'
    ? year
    : grouping.kind === 'quarter'
      ? `${year}-Q${Math.ceil(Number(month) / 3)}`
      : `${year}-${month}`;
}

export type DerivedMeasure = {
  id: string;
  label: string;
  expression: string;
  bindings: Record<string, string>;
};
export function createDerivedMeasure(
  id: string,
  label: string,
  expression: string,
  bindings: Readonly<Record<string, string>>,
): DerivedMeasure {
  if (!id || !label.trim() || !expression.trim())
    throw new Error('A name and expression are required');
  const refs = validateExpression(expression, Object.keys(bindings));
  const selected: Record<string, string> = Object.create(null);
  for (const ref of refs) {
    if (!Object.hasOwn(bindings, ref) || !bindings[ref])
      throw new Error(`Unknown variable: ${ref}`);
    selected[ref] = bindings[ref]!;
  }
  // Arithmetic and function errors are surfaced separately for each cell.
  return { id, label: label.trim(), expression, bindings: selected };
}
export function calculateMeasure(
  measure: DerivedMeasure,
  lookup: (id: string) => number | null,
): { value: number | null; error?: string } {
  try {
    const scope: Record<string, number | null> = Object.create(null);
    for (const [name, id] of Object.entries(measure.bindings))
      scope[name] = lookup(id);
    const result = evaluateExpression(measure.expression, scope);
    if (result !== null && typeof result !== 'number')
      throw new Error('Calculated measure must return a number or null');
    return { value: result };
  } catch (error) {
    return {
      value: null,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
export type ValueFilter = {
  measure: string;
  min?: number;
  max?: number;
  top?: number;
  direction: 'top' | 'bottom';
};
export function validValueFilter(f: ValueFilter): boolean {
  return (
    !!f.measure &&
    (f.min === undefined || Number.isFinite(f.min)) &&
    (f.max === undefined || Number.isFinite(f.max)) &&
    (f.min === undefined || f.max === undefined || f.min <= f.max) &&
    (f.top === undefined || (Number.isSafeInteger(f.top) && f.top > 0)) &&
    ['top', 'bottom'].includes(f.direction)
  );
}
/** Filter leaf groups only, using their initial raw marginal. Rebuild the cube from the selected records afterwards. */
export function filterPivotRows<T>(
  records: readonly T[],
  dims: readonly CubeDimension<T>[],
  keys: readonly CubeKey[],
  lookup: (id: string) => number | null,
  filter: ValueFilter,
): T[] {
  if (!validValueFilter(filter)) throw new Error('Invalid pivot value filter');
  const candidates = keys
    .filter((k) => k.values.length === dims.length)
    .map((k) => ({ key: k.id, value: lookup(k.id) }))
    .filter(
      (r): r is { key: string; value: number } =>
        r.value !== null &&
        Number.isFinite(r.value) &&
        (filter.min === undefined || r.value >= filter.min) &&
        (filter.max === undefined || r.value <= filter.max),
    );
  candidates.sort(
    (a, b) =>
      (filter.direction === 'top' ? b.value - a.value : a.value - b.value) ||
      (a.key < b.key ? -1 : a.key > b.key ? 1 : 0),
  );
  const selected = new Set(
    candidates.slice(0, filter.top ?? candidates.length).map((r) => r.key),
  );
  return records.filter((r) => selected.has(tupleKey(r, dims).id));
}
/** Rank and running totals are over displayed leaf rows within their immediate parent.
 * Subtotals and grand totals are deliberately excluded; non-additive measures must not use running sums. */
export function siblingAnalysis(
  keys: readonly CubeKey[],
  depth: number,
  lookup: (id: string) => number | null,
  kind: 'rank' | 'running',
): Map<string, number | null> {
  const groups = new Map<string, CubeKey[]>(),
    out = new Map<string, number | null>();
  if (depth === 0) return out;
  for (const key of keys) {
    if (key.values.length !== depth) continue;
    const parent = JSON.stringify(key.values.slice(0, -1)),
      siblings = groups.get(parent) ?? [];
    siblings.push(key);
    groups.set(parent, siblings);
  }
  for (const siblings of groups.values()) {
    const entries = siblings.map((key) => ({
      id: key.id,
      value: lookup(key.id),
    }));
    if (kind === 'rank') {
      const sorted = entries
        .filter(
          (v): v is { id: string; value: number } =>
            v.value !== null && Number.isFinite(v.value),
        )
        .sort((a, b) => b.value - a.value);
      let previous: number | undefined,
        rank = 0;
      sorted.forEach((entry, i) => {
        if (entry.value !== previous) rank = i + 1;
        out.set(entry.id, rank);
        previous = entry.value;
      });
    } else {
      let sum = 0;
      for (const entry of entries) {
        if (entry.value === null || !Number.isFinite(entry.value)) {
          out.set(entry.id, null);
          continue;
        }
        sum += entry.value;
        out.set(entry.id, Number.isFinite(sum) ? sum : null);
      }
    }
  }
  return out;
}
export function additiveMeasure<T>(measure: CubeMeasure<T>): boolean {
  return measure.aggregate === 'count' || measure.aggregate === 'sum';
}

export type PivotMeasureDisplay =
  import('./pivot.ts').PivotDisplay | 'running' | 'rank';
export type PivotMeasureConfig = {
  key: string;
  measure: string;
  aggregate: import('./pivot.ts').Aggregate;
  weight?: string;
  display?: PivotMeasureDisplay;
};
export type PivotRecordFormula = { id: string; label: string; formula: string };
export type PivotConfiguration = {
  version: 1;
  measureOrder: string[];
  rowIds: string[];
  columnIds: string[];
  configs: PivotMeasureConfig[];
  computed: PivotRecordFormula[];
  derived: DerivedMeasure[];
  groupings: Record<string, DimensionGrouping>;
  fieldFilters: Record<string, string[]>;
  valueFilter: ValueFilter | null;
  formatRules?: PivotFormatRule[];
  subtotals: boolean;
  sort: 'label' | 'asc' | 'desc';
};
const aggregateTypes = [
  'count',
  'sum',
  'average',
  'min',
  'max',
  'distinct',
  'weighted-average',
  'variance',
  'stddev',
];
const displayTypes = [
  'value',
  'percent-row',
  'percent-column',
  'percent-total',
  'running',
  'rank',
];
const record = (v: unknown): Record<string, unknown> => {
  if (!v || typeof v !== 'object' || Array.isArray(v))
    throw new Error('Invalid configuration object');
  return v as Record<string, unknown>;
};
const array = (v: unknown): unknown[] => {
  if (!Array.isArray(v)) throw new Error('Invalid configuration list');
  return v;
};
const string = (v: unknown): string => {
  if (typeof v !== 'string') throw new Error('Invalid configuration text');
  return v;
};
const unique = (v: unknown): string[] => {
  const list = array(v).map(string);
  if (new Set(list).size !== list.length)
    throw new Error('Duplicate configuration IDs');
  return list;
};
/** Reject incompatible configurations atomically, before any UI state is changed. */
export function decodePivotConfiguration(
  input: unknown,
  dimensions: readonly { id: string; kind?: 'date' | 'number' }[],
  measures: readonly string[],
  validateRecordFormula: (formula: string) => boolean,
): PivotConfiguration {
  const v = record(input);
  if (v.version !== 1)
    throw new Error('Unsupported pivot configuration version');
  const measureOrder = unique(v.measureOrder),
    rowIds = unique(v.rowIds),
    columnIds = unique(v.columnIds);
  if (
    [...rowIds, ...columnIds].some(
      (id) => !dimensions.some((d) => d.id === id),
    ) ||
    rowIds.some((id) => columnIds.includes(id))
  )
    throw new Error('Incompatible pivot axes');
  const computed = array(v.computed).map((raw) => {
    const c = record(raw),
      id = string(c.id),
      label = string(c.label),
      formula = string(c.formula);
    if (!id || !label.trim() || !validateRecordFormula(formula))
      throw new Error('Invalid record formula');
    return { id, label, formula };
  });
  // Legacy per-record formulas address the source measures by position.
  if (
    computed.length &&
    JSON.stringify(measureOrder) !== JSON.stringify(measures)
  )
    throw new Error(
      'Source measure order changed; record formulas cannot be restored safely',
    );
  const sourceIds = [...measures, ...computed.map((c) => c.id)];
  if (new Set(sourceIds).size !== sourceIds.length)
    throw new Error('Duplicate source measures');
  const configs = array(v.configs).map((raw) => {
    const c = record(raw),
      key = string(c.key),
      measure = string(c.measure),
      aggregate = string(c.aggregate),
      weight = c.weight === undefined ? undefined : string(c.weight),
      display = c.display === undefined ? 'value' : string(c.display);
    if (
      !key ||
      !aggregateTypes.includes(aggregate) ||
      !displayTypes.includes(display) ||
      (aggregate !== 'count' && !sourceIds.includes(measure)) ||
      (aggregate === 'weighted-average' &&
        (!weight || !sourceIds.includes(weight))) ||
      (display === 'running' && !['sum', 'count'].includes(aggregate))
    )
      throw new Error('Incompatible aggregate configuration');
    return {
      key,
      measure,
      aggregate: aggregate as PivotMeasureConfig['aggregate'],
      weight,
      display: display as PivotMeasureDisplay,
    };
  });
  const derived = array(v.derived).map((raw) => {
    const d = record(raw),
      bindings = Object.fromEntries(
        Object.entries(record(d.bindings)).map(([k, id]) => [k, string(id)]),
      );
    const result = createDerivedMeasure(
      string(d.id),
      string(d.label),
      string(d.expression),
      bindings,
    );
    if (
      Object.values(result.bindings).some(
        (id) => !configs.some((c) => c.key === id),
      )
    )
      throw new Error('Missing calculated measure dependency');
    return result;
  });
  const ids = [...configs.map((c) => c.key), ...derived.map((d) => d.id)];
  if (!ids.length || new Set(ids).size !== ids.length)
    throw new Error('Invalid measure IDs');
  const groupings: Record<string, DimensionGrouping> = Object.create(null);
  for (const [id, g] of Object.entries(record(v.groupings))) {
    const dim = dimensions.find((d) => d.id === id);
    if (
      !dim ||
      !validGrouping(g) ||
      (g.kind !== 'identity' &&
        (g.kind === 'bin' ? dim.kind !== 'number' : dim.kind !== 'date'))
    )
      throw new Error('Incompatible dimension grouping');
    groupings[id] =
      g.kind === 'bin'
        ? { kind: 'bin', width: g.width, origin: g.origin }
        : { kind: g.kind };
  }
  const fieldFilters: Record<string, string[]> = Object.create(null);
  for (const [id, list] of Object.entries(record(v.fieldFilters))) {
    if (!dimensions.some((d) => d.id === id))
      throw new Error('Unknown filter dimension');
    fieldFilters[id] = unique(list);
  }
  let valueFilter: ValueFilter | null = null;
  if (v.valueFilter !== null) {
    const f = record(v.valueFilter);
    const measure = string(f.measure),
      direction = string(f.direction);
    if (!ids.includes(measure) || !['top', 'bottom'].includes(direction))
      throw new Error('Invalid value filter');
    const optionalNumber = (n: unknown): number | undefined => {
      if (n === undefined) return undefined;
      if (typeof n !== 'number' || !Number.isFinite(n))
        throw new Error('Invalid filter bound');
      return n;
    };
    valueFilter = {
      measure,
      direction: direction as ValueFilter['direction'],
      min: optionalNumber(f.min),
      max: optionalNumber(f.max),
      top: optionalNumber(f.top),
    };
    if (!validValueFilter(valueFilter)) throw new Error('Invalid value filter');
  }
  if (
    typeof v.subtotals !== 'boolean' ||
    !['label', 'asc', 'desc'].includes(String(v.sort))
  )
    throw new Error('Invalid display settings');
  const formatRules =
    v.formatRules === undefined
      ? undefined
      : decodePivotFormats(v.formatRules, ids);
  return {
    version: 1,
    measureOrder: [...measures],
    rowIds,
    columnIds,
    configs,
    computed,
    derived,
    groupings,
    fieldFilters,
    valueFilter,
    ...(formatRules ? { formatRules } : {}),
    subtotals: v.subtotals,
    sort: v.sort as PivotConfiguration['sort'],
  };
}

/** Collapsing is presentation-only; never use this list to recompute aggregates. */
export function visiblePivotRows(
  keys: readonly CubeKey[],
  collapsed: ReadonlySet<string>,
): CubeKey[] {
  return keys.filter(
    (k) =>
      !k.values.some(
        (_, i) => i > 0 && collapsed.has(JSON.stringify(k.values.slice(0, i))),
      ),
  );
}
export type PivotFormatRule = {
  id: string;
  measure: string;
  operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq';
  threshold: number;
  tone: 'positive' | 'negative' | 'warning';
};
export function decodePivotFormats(
  input: unknown,
  ids: readonly string[],
): PivotFormatRule[] {
  const rules = array(input).map((raw) => {
    const r = record(raw),
      id = string(r.id),
      measure = string(r.measure),
      operator = string(r.operator),
      tone = string(r.tone);
    if (
      !id ||
      !ids.includes(measure) ||
      !['gt', 'gte', 'lt', 'lte', 'eq'].includes(operator) ||
      !['positive', 'negative', 'warning'].includes(tone) ||
      typeof r.threshold !== 'number' ||
      !Number.isFinite(r.threshold)
    )
      throw new Error('Invalid pivot formatting rule');
    return {
      id,
      measure,
      operator: operator as PivotFormatRule['operator'],
      threshold: r.threshold,
      tone: tone as PivotFormatRule['tone'],
    };
  });
  if (new Set(rules.map((r) => r.id)).size !== rules.length)
    throw new Error('Duplicate pivot formatting rules');
  return rules;
}
/** Rules target displayed numeric values (percentage fractions, rank, or running sum).
 * First matching rule wins, and empty/error cells never match. */
export function pivotTone(
  rules: readonly PivotFormatRule[],
  measure: string,
  value: number | null,
): PivotFormatRule['tone'] | undefined {
  if (value === null || !Number.isFinite(value)) return undefined;
  return rules.find(
    (r) =>
      r.measure === measure &&
      (r.operator === 'gt'
        ? value > r.threshold
        : r.operator === 'gte'
          ? value >= r.threshold
          : r.operator === 'lt'
            ? value < r.threshold
            : r.operator === 'lte'
              ? value <= r.threshold
              : value === r.threshold),
  )?.tone;
}
