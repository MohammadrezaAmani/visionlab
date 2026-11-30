import { useMemo, useState, type ReactNode } from 'react';
import {
  Download,
  Plus,
  Trash2,
  GripVertical,
  ArrowUp,
  ArrowDown,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';
import { SelectField } from '../ui/SelectField';
import { SearchSelect } from '../forms/controls';
import { Button } from '../ui/Button';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '../ui/dialog';
import {
  pivotHierarchy,
  matchesPrefix,
  sortHierarchy,
  tupleKey,
  pivotDisplay,
  type Aggregate,
  type CubeMeasure,
} from './pivot';
import { FormulaEditor } from '../forms/FormulaEditor';
import {
  evaluateFormula,
  cellAddress,
  validFormulaSyntax,
} from './sheet-formula';
import { Input } from '../ui/Input';
import { Checkbox } from '../ui/checkbox';
import { moveBefore } from './table-operations';
import { encodeCSV } from './model';
import { ExpressionEditor } from '../forms/ExpressionEditor';
import {
  additiveMeasure,
  calculateMeasure,
  createDerivedMeasure,
  filterPivotRows,
  groupDimension,
  siblingAnalysis,
  validGrouping,
  validValueFilter,
  type DerivedMeasure,
  type DimensionGrouping,
  type ValueFilter,
  type PivotConfiguration,
  type PivotMeasureConfig,
  type PivotMeasureDisplay,
  decodePivotConfiguration,
  visiblePivotRows,
  decodePivotFormats,
  pivotTone,
  type PivotFormatRule,
} from './pivot-analysis';
import './pivot-analysis.css';
export type PivotDimension<T> = {
  id: string;
  label: string;
  value: (row: T) => string;
  kind?: 'date' | 'number';
};
export type PivotMeasure<T> = {
  id: string;
  label: string;
  value: (row: T) => number | null;
};
type DisplayMode = PivotMeasureDisplay;
type MeasureConfig = PivotMeasureConfig;
type DisplayMeasure<T> = {
  id: string;
  label: string;
  display: DisplayMode;
  base?: CubeMeasure<T>;
  derived?: DerivedMeasure;
};
const identity: DimensionGrouping = { kind: 'identity' };
export function PivotTable<T>({
  data,
  dimensions,
  measures,
  locale = 'en',
  renderRecord,
  storageKey,
}: {
  data: readonly T[];
  dimensions: PivotDimension<T>[];
  measures: PivotMeasure<T>[];
  locale?: string;
  storageKey?: string;
  renderRecord?: (record: T) => ReactNode;
}) {
  const fa = locale.startsWith('fa'),
    dir = /^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr',
    t = (a: string, b: string) => (fa ? a : b);
  const [rowIds, setRowIds] = useState<string[]>(() =>
      dimensions[0] ? [dimensions[0].id] : [],
    ),
    [columnIds, setColumnIds] = useState<string[]>(() =>
      dimensions[1] ? [dimensions[1].id] : [],
    );
  const [configs, setConfigs] = useState<MeasureConfig[]>(() => [
    {
      key: crypto.randomUUID(),
      measure: measures[0]?.id ?? '',
      aggregate: 'count',
    },
  ]);
  const [subtotals, setSubtotals] = useState(true),
    [computed, setComputed] = useState<
      { id: string; label: string; formula: string }[]
    >([]),
    [formula, setFormula] = useState(''),
    [formulaName, setFormulaName] = useState(''),
    [drag, setDrag] = useState<string | null>(null);
  const references = measures.map((m, i) => {
    let c = '';
    for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26))
      c = String.fromCharCode(65 + ((n - 1) % 26)) + c;
    return { value: `${c}1`, label: `${c}1 · ${m.label}` };
  });
  const evaluate = (formula: string, row: T) =>
    evaluateFormula(
      formula,
      (address) => {
        const p = cellAddress(address);
        if (!p || p[0] !== 0 || !measures[p[1]]) return '#REF!';
        return measures[p[1]]!.value(row) ?? '';
      },
      (start, end) => {
        const a = cellAddress(start),
          b = cellAddress(end);
        if (
          !a ||
          !b ||
          a[0] !== 0 ||
          b[0] !== 0 ||
          Math.max(a[1], b[1]) >= measures.length
        )
          return ['#REF!'];
        return measures
          .slice(Math.min(a[1], b[1]), Math.max(a[1], b[1]) + 1)
          .map((m) => m.value(row) ?? '');
      },
    );
  const sources = [
    ...measures,
    ...computed.map((m) => ({
      ...m,
      value: (row: T) => {
        const v = evaluate(m.formula, row);
        return typeof v === 'number' ? v : null;
      },
    })),
  ];
  const [sort, setSort] = useState<PivotConfiguration['sort']>('label');
  const [detail, setDetail] = useState<{
    row: string | null;
    column: string | null;
  } | null>(null);
  const [groupings, setGroupings] = useState<Record<string, DimensionGrouping>>(
    {},
  );
  const [derived, setDerived] = useState<DerivedMeasure[]>([]),
    [derivedName, setDerivedName] = useState(''),
    [derivedExpression, setDerivedExpression] = useState(''),
    [derivedError, setDerivedError] = useState('');
  const [valueFilter, setValueFilter] = useState<ValueFilter | null>(null);
  const [formatRules, setFormatRules] = useState<PivotFormatRule[]>([]);
  const collapseScope = JSON.stringify([rowIds, groupings]),
    [collapse, setCollapse] = useState<{ scope: string; ids: string[] }>({
      scope: '',
      ids: [],
    });
  const collapsed = new Set(
    collapse.scope === collapseScope ? collapse.ids : [],
  );
  const grouped = dimensions.map((d) => ({
    ...d,
    value: (row: T) =>
      groupDimension(d.value(row), groupings[d.id] ?? identity),
  }));
  const rows = rowIds.flatMap((id) => grouped.find((d) => d.id === id) ?? []),
    columns = columnIds.flatMap((id) => grouped.find((d) => d.id === id) ?? []);
  const labels: Record<Aggregate, string> = {
    count: t('تعداد', 'Count'),
    sum: t('جمع', 'Sum'),
    average: t('میانگین', 'Average'),
    min: t('کمینه', 'Minimum'),
    max: t('بیشینه', 'Maximum'),
    distinct: t('تعداد یکتا', 'Distinct count'),
    'weighted-average': t('میانگین وزنی', 'Weighted average'),
    variance: t('واریانس جامعه', 'Population variance'),
    stddev: t('انحراف معیار جامعه', 'Population standard deviation'),
  };
  const displays: Record<DisplayMode, string> = {
    value: t('مقدار', 'Value'),
    'percent-row': t('درصد ردیف', '% of row'),
    'percent-column': t('درصد ستون', '% of column'),
    'percent-total': t('درصد کل', '% of total'),
    running: t('جمع تجمعی در گروه', 'Running sum within parent'),
    rank: t('رتبه در گروه', 'Rank within parent'),
  };
  const base: (CubeMeasure<T> & { label: string; display: DisplayMode })[] =
    configs.flatMap((config) => {
      const source = sources.find((m) => m.id === config.measure);
      if (config.aggregate !== 'count' && !source) return [];
      const weight = sources.find((m) => m.id === config.weight);
      if (config.aggregate === 'weighted-average' && !weight) return [];
      const display =
        config.display === 'running' &&
        !['sum', 'count'].includes(config.aggregate)
          ? 'value'
          : (config.display ?? 'value');
      return [
        {
          id: config.key,
          aggregate: config.aggregate,
          value: source?.value ?? (() => null),
          weight: weight?.value,
          display,
          label:
            (config.aggregate === 'count'
              ? labels.count
              : `${labels[config.aggregate]} · ${source?.label ?? ''}`) +
            (display === 'value' ? '' : ` · ${displays[display]}`),
        },
      ];
    });
  const active: DisplayMeasure<T>[] = [
    ...base.map((m) => ({
      id: m.id,
      label: m.label,
      display: m.display,
      base: m,
    })),
    ...derived.map((m) => ({
      id: m.id,
      label: m.label,
      display: 'value' as const,
      derived: m,
    })),
  ];
  const [fieldFilters, setFieldFilters] = useState<Record<string, string[]>>(
    {},
  );
  // Source filters retain their raw-value semantics even after regrouping.
  const source = useMemo(
    () =>
      data.filter((record) =>
        dimensions.every(
          (d) =>
            !fieldFilters[d.id]?.length ||
            fieldFilters[d.id]!.includes(d.value(record)),
        ),
      ),
    [data, dimensions, fieldFilters],
  );
  const initial = useMemo(
    () => pivotHierarchy(source, rows, columns, base),
    [
      source,
      dimensions,
      measures,
      rowIds,
      columnIds,
      configs,
      computed,
      locale,
      groupings,
    ],
  );
  type Cube = typeof initial;
  const raw = (
    cube: Cube,
    r: string | null,
    c: string | null,
    m: DisplayMeasure<T>,
  ): { value: number | null; error?: string } =>
    m.base
      ? { value: cube.value(r, c, m.base) }
      : calculateMeasure(m.derived!, (id) => {
          const source = base.find((b) => b.id === id);
          if (!source) throw new Error('Referenced aggregate is unavailable');
          return cube.value(r, c, source);
        });
  const filterMeasure = active.find((m) => m.id === valueFilter?.measure);
  const filterResult = useMemo(() => {
    try {
      return {
        records:
          valueFilter && filterMeasure && rows.length
            ? filterPivotRows(
                source,
                rows,
                initial.rows,
                (id) => {
                  const result = raw(initial, id, null, filterMeasure);
                  if (result.error) throw new Error(result.error);
                  return result.value;
                },
                valueFilter,
              )
            : source,
        error: '',
      };
    } catch (error) {
      return {
        records: source,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }, [source, initial, valueFilter, derived]);
  const filtered = filterResult.records;
  const cube = useMemo(
    () =>
      filtered === source
        ? initial
        : pivotHierarchy(filtered, rows, columns, base),
    [filtered, initial],
  );
  const fmt = new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }),
    format = (v: number | null) => (v === null ? '—' : fmt.format(v)),
    keyLabel = (v: string[]) =>
      v.length ? v.map((s) => s || '—').join(' / ') : t('همه', 'All');
  const total = t('جمع کل', 'Total');
  const sortCompare = (
    a: (typeof cube.rows)[number],
    b: (typeof cube.rows)[number],
  ) =>
    active.length && (sort === 'asc' || sort === 'desc')
      ? (sort === 'asc' ? 1 : -1) *
        ((raw(cube, a.id, null, active[0]!).value ?? 0) -
          (raw(cube, b.id, null, active[0]!).value ?? 0))
      : keyLabel(a.values).localeCompare(keyLabel(b.values), locale);
  const sorted = sortHierarchy(cube.rows, sortCompare).filter(
      (r) => subtotals || r.values.length === rows.length,
    ),
    shownColumns = sortHierarchy(cube.columns, (a, b) =>
      keyLabel(a.values).localeCompare(keyLabel(b.values), locale),
    ).filter((c) => subtotals || c.values.length === columns.length);
  const visibleRows = subtotals ? visiblePivotRows(sorted, collapsed) : sorted;
  function toggleGroup(id: string) {
    setCollapse({
      scope: collapseScope,
      ids: collapsed.has(id)
        ? [...collapsed].filter((x) => x !== id)
        : [...collapsed, id],
    });
  }
  // Cache sibling calculations for each column/measure, including the marginal.
  const series = new Map<string, Map<string, number | null>>();
  const shownValue = (
    r: string | null,
    c: string | null,
    m: DisplayMeasure<T>,
  ): number | null => {
    if (m.display === 'running' || m.display === 'rank') {
      if (
        r === null ||
        !m.base ||
        (m.display === 'running' && !additiveMeasure(m.base))
      )
        return null;
      const key = JSON.stringify([c, m.id]);
      let values = series.get(key);
      if (!values) {
        values = siblingAnalysis(
          sorted,
          rows.length,
          (id) => cube.value(id, c, m.base!),
          m.display,
        );
        series.set(key, values);
      }
      return values.get(r) ?? null;
    }
    return m.base
      ? pivotDisplay(cube, r, c, m.base, m.display)
      : raw(cube, r, c, m).value;
  };
  const bindings = Object.fromEntries(base.map((m, i) => [`M${i + 1}`, m.id]));
  const variables = Object.fromEntries(
    base.map((m, i) => [`M${i + 1}`, cube.value(null, null, m)]),
  );
  function addDerived() {
    try {
      const next = createDerivedMeasure(
        crypto.randomUUID(),
        derivedName,
        derivedExpression,
        bindings,
      );
      if (derived.some((m) => m.label === next.label))
        throw new Error('Duplicate measure name');
      setDerived((old) => [...old, next]);
      setDerivedName('');
      setDerivedExpression('');
      setDerivedError('');
    } catch (error) {
      setDerivedError(error instanceof Error ? error.message : String(error));
    }
  }
  const referenced = (id: string) =>
    derived.some((m) => Object.values(m.bindings).includes(id));
  const usesSource = (c: MeasureConfig, id: string) =>
    (c.aggregate !== 'count' && c.measure === id) ||
    (c.aggregate === 'weighted-average' && c.weight === id);
  const groupLabel = (values: string[], depth: number) =>
    keyLabel(values) +
    (values.length < depth ? ` · ${t('جمع گروه', 'Subtotal')}` : '');
  const sourceRows = detail
    ? filtered.filter(
        (r) =>
          matchesPrefix(tupleKey(r, rows).values, detail.row) &&
          matchesPrefix(tupleKey(r, columns).values, detail.column),
      )
    : [];
  function place(id: string, axis: 'row' | 'column', before?: string) {
    const existing = dimensions.some((d) => d.id === id);
    if (!existing) return;
    const reorder = (items: string[]) =>
      before && items.includes(before)
        ? moveBefore(items.includes(id) ? items : [...items, id], id, before)
        : items.includes(id)
          ? items
          : [...items, id];
    if (axis === 'row') {
      setRowIds(reorder);
      setColumnIds((old) => old.filter((v) => v !== id));
    } else {
      setColumnIds(reorder);
      setRowIds((old) => old.filter((v) => v !== id));
    }
    setDrag(null);
  }
  function axisFields(ids: string[], axis: 'row' | 'column') {
    return (
      <div
        className="pivot-drop"
        onDragOver={(e) => {
          if (drag) e.preventDefault();
        }}
        onDrop={(e) => {
          e.preventDefault();
          if (drag) place(drag, axis);
        }}
      >
        {ids.map((id, i) => (
          <div
            key={id}
            className="pivot-field"
            draggable
            onDragStart={(e) => {
              setDrag(id);
              e.dataTransfer.setData('text/plain', id);
            }}
            onDragEnd={() => setDrag(null)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.stopPropagation();
              e.preventDefault();
              if (drag) place(drag, axis, id);
            }}
          >
            <GripVertical size={14} />
            <span>{dimensions.find((d) => d.id === id)?.label ?? id}</span>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              disabled={i === 0}
              aria-label={t('بالا', 'Move up')}
              onClick={() => place(id, axis, ids[i - 1])}
            >
              <ArrowUp size={14} />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              disabled={i === ids.length - 1}
              aria-label={t('پایین', 'Move down')}
              onClick={() => place(ids[i + 1]!, axis, id)}
            >
              <ArrowDown size={14} />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={t('حذف', 'Remove')}
              onClick={() => {
                const setter = axis === 'row' ? setRowIds : setColumnIds;
                setter((old) => old.filter((v) => v !== id));
              }}
            >
              <Trash2 size={14} />
            </Button>
          </div>
        ))}
      </div>
    );
  }
  const update = (key: string, changes: Partial<MeasureConfig>) =>
    setConfigs((old) =>
      old.map((c) => (c.key === key ? { ...c, ...changes } : c)),
    );
  const [configMessage, setConfigMessage] = useState(''),
    [configError, setConfigError] = useState(false),
    [restoreEpoch, setRestoreEpoch] = useState(0);
  const snapshot = (): PivotConfiguration => ({
    version: 1,
    measureOrder: measures.map((m) => m.id),
    rowIds,
    columnIds,
    configs,
    computed,
    derived,
    groupings,
    fieldFilters,
    valueFilter,
    formatRules,
    subtotals,
    sort,
  });
  const decode = (value: unknown) =>
    decodePivotConfiguration(
      value,
      dimensions,
      measures.map((m) => m.id),
      validFormulaSyntax,
    );
  function saveConfiguration() {
    if (!storageKey) return;
    try {
      const config = decode(snapshot());
      localStorage.setItem(storageKey, JSON.stringify(config));
      setConfigError(false);
      setConfigMessage(t('تنظیمات ذخیره شد', 'Configuration saved'));
    } catch (error) {
      setConfigError(true);
      setConfigMessage(String(error));
    }
  }
  function restoreConfiguration() {
    if (!storageKey) return;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved === null)
        throw new Error(
          t('تنظیمات ذخیره‌شده وجود ندارد', 'No saved configuration'),
        );
      const config = decode(JSON.parse(saved));
      setRowIds(config.rowIds);
      setColumnIds(config.columnIds);
      setConfigs(config.configs);
      setComputed(config.computed);
      setDerived(config.derived);
      setGroupings(config.groupings);
      setFieldFilters(config.fieldFilters);
      setValueFilter(config.valueFilter);
      setFormatRules(config.formatRules ?? []);
      setCollapse({ scope: '', ids: [] });
      setSubtotals(config.subtotals);
      setSort(config.sort);
      setDetail(null);
      setRestoreEpoch((n) => n + 1);
      setConfigError(false);
      setConfigMessage(t('تنظیمات بازیابی شد', 'Configuration restored'));
    } catch (error) {
      setConfigError(true);
      setConfigMessage(String(error));
    }
  }
  const exportValue = (
    r: string | null,
    c: string | null,
    m: DisplayMeasure<T>,
  ) => (m.derived && raw(cube, r, c, m).error ? '#ERR' : shownValue(r, c, m));
  function exportPivot() {
    const header = [
      rows.map((d) => d.label).join(' / ') || t('ردیف', 'Row'),
      ...shownColumns.flatMap((c) =>
        active.map(
          (m) => `${groupLabel(c.values, columns.length)} · ${m.label}`,
        ),
      ),
      ...active.map((m) => `${total} · ${m.label}`),
    ];
    const lines = sorted.map((r) => [
      groupLabel(r.values, rows.length),
      ...shownColumns.flatMap((c) =>
        active.map((m) => exportValue(r.id, c.id, m)),
      ),
      ...active.map((m) => exportValue(r.id, null, m)),
    ]);
    lines.push([
      total,
      ...shownColumns.flatMap((c) =>
        active.map((m) => exportValue(null, c.id, m)),
      ),
      ...active.map((m) => exportValue(null, null, m)),
    ]);
    const url = URL.createObjectURL(
      new Blob([encodeCSV(header, lines)], { type: 'text/csv;charset=utf-8' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pivot.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const cell = (
    row: string | null,
    column: string | null,
    measure: DisplayMeasure<T>,
  ) => {
    const result = measure.derived ? raw(cube, row, column, measure) : null;
    const value = result ? result.value : shownValue(row, column, measure);
    return (
      <td
        key={measure.id}
        data-pivot-tone={
          result?.error ? undefined : pivotTone(formatRules, measure.id, value)
        }
      >
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="ds-pivot-cell"
          title={result?.error}
          aria-label={result?.error ?? undefined}
          onClick={() => setDetail({ row, column })}
        >
          {result?.error ? (
            <span className="tpl-error">#ERR</span>
          ) : value === null ? (
            '—'
          ) : measure.display.startsWith('percent-') ? (
            new Intl.NumberFormat(locale, {
              style: 'percent',
              maximumFractionDigits: 2,
            }).format(value)
          ) : (
            format(value)
          )}
        </Button>
      </td>
    );
  };
  return (
    <section className="tpl-table" dir={dir}>
      {storageKey && (
        <div className="tpl-row">
          <Button type="button" variant="outline" onClick={saveConfiguration}>
            {t('ذخیره تنظیمات تحلیل', 'Save analysis configuration')}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={restoreConfiguration}
          >
            {t('بازیابی تنظیمات تحلیل', 'Restore analysis configuration')}
          </Button>
          {configMessage && (
            <small
              role={configError ? 'alert' : 'status'}
              className={configError ? 'tpl-error' : undefined}
            >
              {configMessage}
            </small>
          )}
        </div>
      )}
      <div className="ds-pivot-config">
        <div>
          <label>{t('ابعاد ردیف', 'Row dimensions')}</label>
          <SearchSelect
            multiple
            value={rowIds}
            locale={locale}
            options={dimensions
              .filter((d) => !columnIds.includes(d.id))
              .map((d) => ({ value: d.id, label: d.label }))}
            onChange={setRowIds}
          />
          {axisFields(rowIds, 'row')}
        </div>
        <div>
          <label>{t('ابعاد ستون', 'Column dimensions')}</label>
          <SearchSelect
            multiple
            value={columnIds}
            locale={locale}
            options={dimensions
              .filter((d) => !rowIds.includes(d.id))
              .map((d) => ({ value: d.id, label: d.label }))}
            onChange={setColumnIds}
          />
          {axisFields(columnIds, 'column')}
        </div>
        <div className="ds-pivot-measures">
          <label>{t('محاسبات', 'Measures')}</label>
          {configs.map((config) => (
            <div key={config.key} className="ds-pivot-measure">
              <SelectField
                label={t('تابع تجمیع', 'Aggregate')}
                value={config.aggregate}
                dir={dir}
                options={Object.entries(labels).map(([value, label]) => ({
                  value,
                  label,
                  disabled: value !== 'count' && !sources.length,
                }))}
                onChange={(v) =>
                  update(config.key, {
                    aggregate: v as Aggregate,
                    weight: config.weight ?? sources[0]?.id,
                    display:
                      config.display === 'running' &&
                      !['sum', 'count'].includes(v)
                        ? 'value'
                        : config.display,
                  })
                }
              />
              {config.aggregate !== 'count' && (
                <SelectField
                  label={t('مقدار', 'Measure')}
                  value={config.measure}
                  dir={dir}
                  options={sources.map((m) => ({
                    value: m.id,
                    label: m.label,
                  }))}
                  onChange={(v) => update(config.key, { measure: v })}
                />
              )}
              {config.aggregate === 'weighted-average' && (
                <SelectField
                  label={t('وزن', 'Weight')}
                  dir={dir}
                  value={config.weight ?? ''}
                  options={sources.map((m) => ({
                    value: m.id,
                    label: m.label,
                  }))}
                  onChange={(v) => update(config.key, { weight: v })}
                />
              )}
              <SelectField
                label={t('نمایش مقدار', 'Show values as')}
                dir={dir}
                value={config.display ?? 'value'}
                options={Object.entries(displays).map(([value, label]) => ({
                  value,
                  label,
                  disabled:
                    value === 'running' &&
                    !['sum', 'count'].includes(config.aggregate),
                }))}
                onChange={(v) =>
                  update(config.key, { display: v as DisplayMode })
                }
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disabled={configs.length === 1 || referenced(config.key)}
                aria-label={t('حذف محاسبه', 'Remove measure')}
                onClick={() => {
                  setConfigs((old) => old.filter((c) => c.key !== config.key));
                  if (valueFilter?.measure === config.key) setValueFilter(null);
                  setFormatRules((old) =>
                    old.filter((r) => r.measure !== config.key),
                  );
                }}
              >
                <Trash2 size={16} />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setConfigs((old) => [
                ...old,
                {
                  key: crypto.randomUUID(),
                  measure: measures[0]?.id ?? '',
                  aggregate: measures.length ? 'sum' : 'count',
                },
              ])
            }
          >
            <Plus size={15} />
            {t('محاسبه جدید', 'Add measure')}
          </Button>
        </div>
      </div>
      <div className="pivot-filter-controls">
        <strong>{t('فیلتر ابعاد', 'Dimension filters')}</strong>
        <div className="pivot-filter-grid">
          {dimensions.map((d) => (
            <div key={d.id}>
              <label>{d.label}</label>
              <SearchSelect
                locale={locale}
                multiple
                options={[...new Set(data.map(d.value))]
                  .sort((a, b) => a.localeCompare(b, locale))
                  .map((value) => ({
                    value,
                    label: value || t('خالی', 'Blank'),
                  }))}
                placeholder={t('همه', 'All')}
                value={fieldFilters[d.id] ?? []}
                onChange={(values) =>
                  setFieldFilters((old) => ({ ...old, [d.id]: values }))
                }
              />
            </div>
          ))}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setFieldFilters({})}
          disabled={!Object.values(fieldFilters).some((v) => v.length)}
        >
          {t('پاک‌کردن فیلترها', 'Clear filters')}
        </Button>
        <small role="status">
          {fmt.format(filtered.length)} / {fmt.format(data.length)}
        </small>
      </div>
      <div className="pivot-calculated">
        <strong>
          {t('فیلد محاسباتی (برای هر رکورد)', 'Calculated field (per record)')}
        </strong>
        <Input
          value={formulaName}
          onChange={(e) => setFormulaName(e.target.value)}
          placeholder={t('نام فیلد', 'Field name')}
          aria-label={t('نام فیلد', 'Field name')}
        />
        <FormulaEditor
          locale={locale}
          value={formula}
          onChange={setFormula}
          references={references}
          evaluate={
            data[0] === undefined ? undefined : (v) => evaluate(v, data[0]!)
          }
        />
        <Button
          type="button"
          variant="outline"
          disabled={
            !formulaName.trim() ||
            !validFormulaSyntax(formula) ||
            computed.some((c) => c.label === formulaName.trim())
          }
          onClick={() => {
            const id = crypto.randomUUID();
            setComputed((old) => [
              ...old,
              { id, label: formulaName.trim(), formula },
            ]);
            setConfigs((old) => [
              ...old,
              { key: crypto.randomUUID(), measure: id, aggregate: 'sum' },
            ]);
            setFormula('');
            setFormulaName('');
          }}
        >
          {t('افزودن فیلد', 'Add field')}
        </Button>
        {computed.map((c) => (
          <div key={c.id} className="tpl-row">
            <span>{c.label}</span>
            <code dir="ltr">{c.formula}</code>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={configs.some(
                (v) => usesSource(v, c.id) && referenced(v.key),
              )}
              aria-label={t('حذف فیلد', 'Remove field')}
              onClick={() => {
                setComputed((old) => old.filter((v) => v.id !== c.id));
                setConfigs((old) => old.filter((v) => !usesSource(v, c.id)));
                if (
                  configs.some(
                    (v) =>
                      usesSource(v, c.id) && v.key === valueFilter?.measure,
                  )
                )
                  setValueFilter(null);
                setFormatRules((old) =>
                  old.filter(
                    (r) =>
                      !configs.some(
                        (v) => usesSource(v, c.id) && v.key === r.measure,
                      ),
                  ),
                );
              }}
            >
              <Trash2 size={14} />
            </Button>
          </div>
        ))}
      </div>
      {dimensions.some((d) => d.kind) && (
        <section className="pivot-analysis-panel">
          <strong>{t('گروه‌بندی ابعاد', 'Dimension grouping')}</strong>
          <div className="pivot-analysis-grid">
            {dimensions
              .filter((d) => d.kind)
              .map((d) => (
                <GroupingEditor
                  key={`${d.id}:${restoreEpoch}`}
                  label={d.label}
                  kind={d.kind!}
                  value={groupings[d.id] ?? identity}
                  locale={locale}
                  onChange={(g) => {
                    setGroupings((old) => ({ ...old, [d.id]: g }));
                  }}
                />
              ))}
          </div>
        </section>
      )}
      <section className="pivot-analysis-panel">
        <strong>
          {t(
            'محاسبه روی نتایج تجمیع‌شده',
            'Calculated measures (after aggregation)',
          )}
        </strong>
        <div className="pivot-analysis-grid">
          <div>
            <Input
              value={derivedName}
              onChange={(e) => setDerivedName(e.target.value)}
              placeholder={t('نام محاسبه', 'Measure name')}
              aria-label={t('نام محاسبه', 'Measure name')}
            />
            <ExpressionEditor
              locale={locale}
              value={derivedExpression}
              onChange={setDerivedExpression}
              variables={variables}
            />
            <Button
              type="button"
              variant="outline"
              disabled={!derivedName.trim() || !derivedExpression.trim()}
              onClick={addDerived}
            >
              {t('افزودن محاسبه', 'Add calculated measure')}
            </Button>
            {derivedError && (
              <p role="alert" className="tpl-error">
                {derivedError}
              </p>
            )}
          </div>
          <div>
            <small>
              {t(
                'متغیرها مقادیر خام تجمیع‌شده هستند و به شناسه ثابت محاسبه متصل می‌شوند.',
                'Variables are raw aggregates bound to stable measure IDs.',
              )}
            </small>
            {base.map((m, i) => (
              <div key={m.id}>
                <code dir="ltr">M{i + 1}</code> · {m.label}
              </div>
            ))}
          </div>
        </div>
        {derived.map((m) => (
          <div key={m.id} className="tpl-row">
            <span>{m.label}</span>
            <code dir="ltr">{m.expression}</code>
            <small>
              {Object.entries(m.bindings)
                .map(
                  ([name, id]) =>
                    `${name}: ${base.find((b) => b.id === id)?.label ?? t('ناموجود', 'Missing')}`,
                )
                .join(' · ')}
            </small>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t('حذف محاسبه', 'Remove calculated measure')}
              onClick={() => {
                setDerived((old) => old.filter((x) => x.id !== m.id));
                if (valueFilter?.measure === m.id) setValueFilter(null);
                setFormatRules((old) => old.filter((r) => r.measure !== m.id));
              }}
            >
              <Trash2 size={14} />
            </Button>
          </div>
        ))}
      </section>
      <PivotValueFilter
        key={restoreEpoch}
        locale={locale}
        measures={active}
        value={valueFilter}
        disabled={!rows.length}
        onChange={setValueFilter}
      />
      {filterResult.error && (
        <p role="alert" className="tpl-error">
          {t('فیلتر مقدار اعمال نشد:', 'Value filter not applied:')}{' '}
          {filterResult.error}
        </p>
      )}
      <PivotFormats
        locale={locale}
        measures={active}
        rules={formatRules}
        onChange={setFormatRules}
      />
      <div className="tpl-row">
        <label className="tpl-row">
          <Checkbox
            checked={subtotals}
            onCheckedChange={(v) => setSubtotals(v === true)}
          />
          {t('جمع‌های میانی', 'Subtotals')}
        </label>
        <SelectField
          label={t('مرتب‌سازی', 'Sort')}
          className="ds-pivot-sort"
          dir={dir}
          value={sort}
          options={[
            { value: 'label', label: t('عنوان گروه', 'Group label') },
            { value: 'asc', label: t('مجموع صعودی', 'Total ascending') },
            { value: 'desc', label: t('مجموع نزولی', 'Total descending') },
          ]}
          onChange={(v) => setSort(v as PivotConfiguration['sort'])}
        />
        <Button
          type="button"
          variant="outline"
          disabled={!active.length || !filtered.length || !!filterResult.error}
          onClick={exportPivot}
        >
          <Download size={16} />
          {t('خروجی همه گروه‌ها', 'Export all groups CSV')}
        </Button>
        {subtotals && rows.length > 1 && (
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                setCollapse({
                  scope: collapseScope,
                  ids: cube.rows
                    .filter((r) => r.values.length < rows.length)
                    .map((r) => r.id),
                })
              }
            >
              {t('بستن گروه‌ها', 'Collapse groups')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setCollapse({ scope: collapseScope, ids: [] })}
            >
              {t('بازکردن گروه‌ها', 'Expand groups')}
            </Button>
          </>
        )}
      </div>
      {!filtered.length || !active.length ? (
        <div className="tpl-empty">
          {t('داده یا محاسبه معتبری وجود ندارد.', 'No data or valid measures.')}
        </div>
      ) : (
        <div className="tpl-table-scroll">
          <table className="ds-pivot-table">
            <thead>
              <tr>
                <th rowSpan={2}>
                  {rows.map((d) => d.label).join(' / ') || t('ردیف', 'Row')}
                </th>
                {shownColumns.map((c) => (
                  <th key={c.id} colSpan={active.length}>
                    {groupLabel(c.values, columns.length)}
                  </th>
                ))}
                <th colSpan={active.length}>{total}</th>
              </tr>
              <tr>
                {[...shownColumns, { id: 'total', values: [] }].flatMap((c) =>
                  active.map((m) => <th key={`${c.id}:${m.id}`}>{m.label}</th>),
                )}
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((r) => (
                <tr key={r.id} data-subtotal={r.values.length < rows.length}>
                  <th
                    scope="row"
                    style={{
                      paddingInlineStart:
                        8 + Math.max(0, r.values.length - 1) * 14,
                    }}
                  >
                    {r.values.length < rows.length && subtotals && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-expanded={!collapsed.has(r.id)}
                        aria-label={
                          collapsed.has(r.id)
                            ? t('بازکردن گروه', 'Expand group')
                            : t('بستن گروه', 'Collapse group')
                        }
                        onClick={() => toggleGroup(r.id)}
                      >
                        {collapsed.has(r.id) ? (
                          dir === 'rtl' ? (
                            <ChevronLeft size={14} />
                          ) : (
                            <ChevronRight size={14} />
                          )
                        ) : (
                          <ChevronDown size={14} />
                        )}
                      </Button>
                    )}
                    {groupLabel(r.values, rows.length)}
                  </th>
                  {shownColumns.map((c) => (
                    <CellGroup key={c.id}>
                      {active.map((m) => cell(r.id, c.id, m))}
                    </CellGroup>
                  ))}
                  {active.map((m) => cell(r.id, null, m))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th>{total}</th>
                {shownColumns.map((c) => (
                  <CellGroup key={c.id}>
                    {active.map((m) => cell(null, c.id, m))}
                  </CellGroup>
                ))}
                {active.map((m) => cell(null, null, m))}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <Dialog
        open={!!detail}
        onOpenChange={(open) => {
          if (!open) setDetail(null);
        }}
      >
        {detail && (
          <DialogContent dir={dir} className="ds-pivot-detail">
            <DialogTitle>
              {t('رکوردهای تشکیل‌دهنده', 'Underlying records')}
            </DialogTitle>
            <DialogDescription>
              {fmt.format(sourceRows.length)}{' '}
              {t('رکورد در این گروه', 'records in this group')}
            </DialogDescription>
            {sourceRows.length ? (
              <div className="tpl-table-scroll">
                <table>
                  <thead>
                    <tr>
                      {[...dimensions, ...measures].map((d) => (
                        <th key={d.id}>{d.label}</th>
                      ))}
                      {renderRecord && <th>{t('جزئیات', 'Details')}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {sourceRows.map((record, index) => (
                      <tr key={index}>
                        {dimensions.map((d) => (
                          <td key={d.id}>{d.value(record) || '—'}</td>
                        ))}
                        {measures.map((m) => (
                          <td key={m.id}>{format(m.value(record))}</td>
                        ))}
                        {renderRecord && <td>{renderRecord(record)}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>{t('رکوردی وجود ندارد.', 'No records.')}</p>
            )}
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}
function CellGroup({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

function GroupingEditor({
  label,
  kind,
  value,
  onChange,
  locale,
}: {
  label: string;
  kind: 'date' | 'number';
  value: DimensionGrouping;
  onChange: (value: DimensionGrouping) => void;
  locale: string;
}) {
  const t = (a: string, b: string) => (locale.startsWith('fa') ? a : b);
  const [width, setWidth] = useState(
      value.kind === 'bin' ? String(value.width) : '10',
    ),
    [origin, setOrigin] = useState(
      value.kind === 'bin' ? String(value.origin) : '0',
    );
  const bin: DimensionGrouping = {
    kind: 'bin',
    width: Number(width),
    origin: Number(origin),
  };
  const valid = !!width.trim() && !!origin.trim() && validGrouping(bin);
  return (
    <div className="pivot-analysis-field">
      <label>{label}</label>
      <SelectField
        label={label}
        value={value.kind}
        options={[
          { value: 'identity', label: t('بدون گروه‌بندی', 'No grouping') },
          ...(kind === 'date'
            ? [
                { value: 'year', label: t('سال میلادی', 'Gregorian year') },
                {
                  value: 'quarter',
                  label: t('فصل میلادی', 'Gregorian quarter'),
                },
                { value: 'month', label: t('ماه میلادی', 'Gregorian month') },
              ]
            : [{ value: 'bin', label: t('بازه عددی', 'Numeric bins') }]),
        ]}
        onChange={(v) => {
          if (v === 'bin')
            onChange(valid ? bin : { kind: 'bin', width: 10, origin: 0 });
          else if (
            v === 'identity' ||
            v === 'year' ||
            v === 'quarter' ||
            v === 'month'
          )
            onChange({ kind: v });
        }}
      />
      {value.kind === 'bin' && (
        <>
          <Input
            dir="ltr"
            inputMode="decimal"
            value={width}
            onChange={(e) => setWidth(e.target.value)}
            aria-label={t('عرض بازه', 'Bin width')}
          />
          <Input
            dir="ltr"
            inputMode="decimal"
            value={origin}
            onChange={(e) => setOrigin(e.target.value)}
            aria-label={t('مبدأ بازه', 'Bin origin')}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!valid}
            onClick={() => onChange(bin)}
          >
            {t('اعمال بازه‌ها', 'Apply bins')}
          </Button>
        </>
      )}
    </div>
  );
}
function PivotValueFilter({
  locale,
  measures,
  value,
  onChange,
  disabled,
}: {
  locale: string;
  measures: readonly { id: string; label: string }[];
  value: ValueFilter | null;
  onChange: (v: ValueFilter | null) => void;
  disabled?: boolean;
}) {
  const t = (a: string, b: string) => (locale.startsWith('fa') ? a : b);
  const [measure, setMeasure] = useState(value?.measure ?? ''),
    [min, setMin] = useState(value?.min?.toString() ?? ''),
    [max, setMax] = useState(value?.max?.toString() ?? ''),
    [top, setTop] = useState(value?.top?.toString() ?? ''),
    [direction, setDirection] = useState<'top' | 'bottom'>(
      value?.direction ?? 'top',
    );
  const selected = measures.some((m) => m.id === measure)
    ? measure
    : (measures[0]?.id ?? '');
  const draft: ValueFilter = {
    measure: selected,
    min: min.trim() ? Number(min) : undefined,
    max: max.trim() ? Number(max) : undefined,
    top: top.trim() ? Number(top) : undefined,
    direction,
  };
  const valid =
    validValueFilter(draft) &&
    (draft.min !== undefined ||
      draft.max !== undefined ||
      draft.top !== undefined);
  return (
    <section className="pivot-analysis-panel">
      <strong>
        {t('فیلتر مقدار گروه‌های نهایی', 'Leaf group value filter')}
      </strong>
      <small>
        {t(
          'فیلتر بر اساس جمع حاشیه‌ای هر گروه است؛ جمع کل و Drill-through از رکوردهای باقی‌مانده محاسبه می‌شوند.',
          'Filter by each leaf group marginal; totals and drill-through use retained records.',
        )}
      </small>
      <div className="pivot-analysis-grid">
        <SelectField
          label={t('محاسبه مبنا', 'Filter measure')}
          value={selected}
          options={measures.map((m) => ({ value: m.id, label: m.label }))}
          onChange={setMeasure}
          disabled={disabled}
        />
        <Input
          value={min}
          onChange={(e) => setMin(e.target.value)}
          inputMode="decimal"
          dir="ltr"
          placeholder={t('کمینه', 'Minimum')}
          aria-label={t('کمینه', 'Minimum')}
          disabled={disabled}
        />
        <Input
          value={max}
          onChange={(e) => setMax(e.target.value)}
          inputMode="decimal"
          dir="ltr"
          placeholder={t('بیشینه', 'Maximum')}
          aria-label={t('بیشینه', 'Maximum')}
          disabled={disabled}
        />
        <SelectField
          label={t('ترتیب انتخاب', 'Selection direction')}
          value={direction}
          options={[
            { value: 'top', label: t('بیشترین', 'Top') },
            { value: 'bottom', label: t('کمترین', 'Bottom') },
          ]}
          onChange={(v) => setDirection(v === 'bottom' ? 'bottom' : 'top')}
          disabled={disabled}
        />
        <Input
          value={top}
          onChange={(e) => setTop(e.target.value)}
          inputMode="numeric"
          dir="ltr"
          placeholder={t(
            'تعداد گروه‌ها (اختیاری)',
            'Number of groups (optional)',
          )}
          aria-label={t('تعداد گروه‌ها', 'Number of groups')}
          disabled={disabled}
        />
      </div>
      <div className="tpl-row">
        <Button
          type="button"
          variant="outline"
          disabled={disabled || !valid}
          onClick={() => onChange(draft)}
        >
          {t('اعمال فیلتر', 'Apply filter')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={!value}
          onClick={() => onChange(null)}
        >
          {t('پاک‌کردن فیلتر مقدار', 'Clear value filter')}
        </Button>
        {value && (
          <small role="status">
            {disabled || !measures.some((m) => m.id === value.measure)
              ? t('فیلتر موقتاً غیرفعال است', 'Filter temporarily inactive')
              : t('فیلتر مقدار فعال است', 'Value filter active')}
          </small>
        )}
      </div>
    </section>
  );
}

function PivotFormats({
  locale,
  measures,
  rules,
  onChange,
}: {
  locale: string;
  measures: readonly { id: string; label: string }[];
  rules: PivotFormatRule[];
  onChange: (rules: PivotFormatRule[]) => void;
}) {
  const t = (a: string, b: string) => (locale.startsWith('fa') ? a : b);
  const [measure, setMeasure] = useState(''),
    [operator, setOperator] = useState<PivotFormatRule['operator']>('gte'),
    [threshold, setThreshold] = useState(''),
    [tone, setTone] = useState<PivotFormatRule['tone']>('positive');
  const selected = measures.some((m) => m.id === measure)
    ? measure
    : (measures[0]?.id ?? '');
  const operators = [
      { value: 'gt', label: '>' },
      { value: 'gte', label: '≥' },
      { value: 'lt', label: '<' },
      { value: 'lte', label: '≤' },
      { value: 'eq', label: '=' },
    ],
    tones = [
      { value: 'positive', label: t('مثبت', 'Positive') },
      { value: 'negative', label: t('منفی', 'Negative') },
      { value: 'warning', label: t('هشدار', 'Warning') },
    ];
  function add() {
    onChange(
      decodePivotFormats(
        [
          ...rules,
          {
            id: crypto.randomUUID(),
            measure: selected,
            operator,
            threshold: Number(threshold),
            tone,
          },
        ],
        measures.map((m) => m.id),
      ),
    );
    setThreshold('');
  }
  return (
    <section className="pivot-analysis-panel">
      <strong>{t('قالب‌بندی شرطی', 'Conditional formatting')}</strong>
      <small>
        {t(
          'شرط بر مقدار نمایشی اعمال می‌شود؛ درصد ۵۰ برابر ۰٫۵ است. اولین قانون منطبق اولویت دارد.',
          'Rules apply to displayed values; 50% is 0.5. First matching rule wins.',
        )}
      </small>
      <div className="pivot-analysis-grid">
        <SelectField
          value={selected}
          options={measures.map((m) => ({ value: m.id, label: m.label }))}
          label={t('محاسبه', 'Measure')}
          onChange={setMeasure}
        />
        <SelectField
          value={operator}
          options={operators}
          label={t('شرط', 'Condition')}
          onChange={(v) => setOperator(v as PivotFormatRule['operator'])}
        />
        <Input
          value={threshold}
          onChange={(e) => setThreshold(e.target.value)}
          dir="ltr"
          inputMode="decimal"
          placeholder={t('آستانه', 'Threshold')}
          aria-label={t('آستانه', 'Threshold')}
        />
        <SelectField
          value={tone}
          options={tones}
          label={t('رنگ وضعیت', 'Tone')}
          onChange={(v) => setTone(v as PivotFormatRule['tone'])}
        />
        <Button
          type="button"
          variant="outline"
          disabled={
            !selected ||
            !threshold.trim() ||
            !Number.isFinite(Number(threshold)) ||
            rules.some((r) => !measures.some((m) => m.id === r.measure))
          }
          onClick={add}
        >
          {t('افزودن قانون', 'Add rule')}
        </Button>
      </div>
      {rules.map((r, index) => (
        <div key={r.id} className="tpl-row">
          <span>
            {measures.find((m) => m.id === r.measure)?.label ??
              t('ناموجود', 'Missing')}
          </span>
          <bdi>
            {operators.find((o) => o.value === r.operator)?.label} {r.threshold}
          </bdi>
          <span data-pivot-tone={r.tone}>
            {tones.find((x) => x.value === r.tone)?.label}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={index === 0}
            aria-label={t('افزایش اولویت', 'Move rule up')}
            onClick={() => {
              const next = [...rules];
              [next[index - 1], next[index]] = [next[index]!, next[index - 1]!];
              onChange(next);
            }}
          >
            <ArrowUp size={14} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('حذف قانون', 'Remove rule')}
            onClick={() => onChange(rules.filter((x) => x.id !== r.id))}
          >
            <Trash2 size={14} />
          </Button>
        </div>
      ))}
    </section>
  );
}
