import {
  isTypedFilter,
  normalizeFilter,
  replaceFilter,
  validateFilter,
  type FilterEntry,
} from './filter-draft.ts';
import {
  validateAdvancedFilter,
  type AdvancedField,
  type FilterGroup,
} from './advanced-filter.ts';
import type { FilterValue } from './model.ts';

export function moveBefore(
  ids: readonly string[],
  source: string,
  target: string,
): string[] {
  if (source === target || !ids.includes(source) || !ids.includes(target))
    return [...ids];
  const next = ids.filter((id) => id !== source);
  next.splice(next.indexOf(target), 0, source);
  return next;
}
export type PinSide = 'top' | 'bottom';
export type RowPins = { top: string[]; bottom: string[] };
export function pinRecord(pins: RowPins, id: string, side?: PinSide): RowPins {
  const next = {
    top: pins.top.filter((v) => v !== id),
    bottom: pins.bottom.filter((v) => v !== id),
  };
  if (side) next[side].push(id);
  return next;
}
/** Pins never resurrect filtered, collapsed or unloaded records. */
export function partitionRows<T>(
  rows: readonly T[],
  id: (row: T) => string,
  pins: RowPins,
) {
  const byId = new Map(rows.map((row) => [id(row), row]));
  const take = (keys: readonly string[]) =>
    keys.flatMap((key) => {
      const row = byId.get(key);
      if (row === undefined) return [];
      byId.delete(key);
      return [row];
    });
  const top = take(pins.top),
    bottom = take(pins.bottom);
  return { top, center: rows.filter((row) => byId.has(id(row))), bottom };
}
export function selectRange(
  ids: readonly string[],
  anchor: string | null,
  target: string,
  checked: boolean,
  previous: Record<string, boolean>,
): Record<string, boolean> {
  const start = anchor === null ? -1 : ids.indexOf(anchor),
    end = ids.indexOf(target);
  if (end < 0) return previous;
  const next = { ...previous };
  const range =
    start < 0
      ? [target]
      : ids.slice(Math.min(start, end), Math.max(start, end) + 1);
  for (const id of range) {
    if (checked) next[id] = true;
    else delete next[id];
  }
  return next;
}
export type QuerySelection = { scope: string; excludedIds: string[] };
export function selectionForPage(
  ids: readonly string[],
  selection: QuerySelection,
): Record<string, boolean> {
  const excluded = new Set(selection.excludedIds);
  return Object.fromEntries(
    ids.filter((id) => !excluded.has(id)).map((id) => [id, true]),
  );
}
export function updateQuerySelection(
  selection: QuerySelection,
  ids: readonly string[],
  next: Record<string, boolean>,
): QuerySelection {
  const excluded = new Set(selection.excludedIds);
  for (const id of ids) {
    if (next[id]) excluded.delete(id);
    else excluded.add(id);
  }
  return { ...selection, excludedIds: [...excluded] };
}
export type FilterPreset = {
  id: string;
  name: string;
  filters: FilterEntry[];
  advanced?: FilterGroup;
};
/** Local storage is untrusted, including filter trees from older schema versions. */
export function decodeFilterPresets(
  value: unknown,
  fields: readonly { id: string; kind: FilterValue['kind'] }[],
  advancedFields?: readonly AdvancedField[],
): FilterPreset[] {
  if (!Array.isArray(value)) throw new Error('Invalid filter presets');
  const ids = new Set<string>(),
    names = new Set<string>();
  const byId = new Map(fields.map((f) => [f.id, f.kind]));
  return value.map((raw) => {
    if (
      !raw ||
      typeof raw !== 'object' ||
      typeof raw.id !== 'string' ||
      !raw.id ||
      typeof raw.name !== 'string' ||
      !raw.name.trim() ||
      !Array.isArray(raw.filters) ||
      ids.has(raw.id) ||
      names.has(raw.name.trim())
    )
      throw new Error('Invalid or duplicate filter preset');
    ids.add(raw.id);
    names.add(raw.name.trim());
    let filters: FilterEntry[] = [];
    for (const entry of raw.filters) {
      if (
        !entry ||
        typeof entry.id !== 'string' ||
        !isTypedFilter(entry.value) ||
        byId.get(entry.id) !== entry.value.kind ||
        validateFilter(entry.value)
      )
        throw new Error('Preset contains an incompatible filter');
      filters = replaceFilter(filters, entry.id, normalizeFilter(entry.value));
    }
    const advanced = raw.advanced as FilterGroup | undefined;
    if (advanced) {
      const validNode = (node: unknown): boolean => {
        if (!node || typeof node !== 'object') return false;
        const n = node as Record<string, unknown>;
        if (typeof n.id !== 'string' || !n.id) return false;
        if (n.type === 'group')
          return (
            (n.join === 'and' || n.join === 'or') &&
            Array.isArray(n.children) &&
            n.children.every(validNode)
          );
        return (
          n.type === 'condition' &&
          typeof n.field === 'string' &&
          typeof n.operator === 'string' &&
          typeof n.value === 'string'
        );
      };
      if (
        !advancedFields ||
        advanced.type !== 'group' ||
        !validNode(advanced) ||
        !validateAdvancedFilter(advanced, advancedFields)
      )
        throw new Error('Preset contains an incompatible advanced filter');
    }
    return { id: raw.id, name: raw.name.trim(), filters, advanced };
  });
}
