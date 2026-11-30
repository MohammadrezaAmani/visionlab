import { decodeFilterPresets } from './table-operations.ts';
import type { FilterEntry } from './filter-draft.ts';
import type { AdvancedField, FilterGroup } from './advanced-filter.ts';
import type { FilterValue } from './model.ts';
export type SavedQuery = {
  search: string;
  filters: FilterEntry[];
  advanced?: FilterGroup;
  sorting: { id: string; desc: boolean }[];
  pageSize: number;
};
export type ViewSchema = {
  filters: readonly { id: string; kind: FilterValue['kind'] }[];
  advancedFields?: readonly AdvancedField[];
  sortableIds: readonly string[];
};
export type SavedTableView = {
  id: string;
  name: string;
  visibility: Record<string, boolean>;
  order: string[];
  pinning: { left: string[]; right: string[] };
  sizing: Record<string, number>;
  grouping: string[];
  view: 'table' | 'cards' | 'compact';
  query?: SavedQuery;
};
export function cleanView(
  value: unknown,
  ids: readonly string[],
  schema?: ViewSchema,
): SavedTableView {
  if (!value || typeof value !== 'object') throw new Error('Invalid view');
  const v = value as SavedTableView;
  const allowed = new Set(ids);
  if (
    typeof v.id !== 'string' ||
    !v.id ||
    typeof v.name !== 'string' ||
    !v.name.trim() ||
    !['table', 'cards', 'compact'].includes(v.view)
  )
    throw new Error('Invalid view');
  const list = (x: unknown) =>
    Array.isArray(x)
      ? [
          ...new Set(
            x.filter(
              (i): i is string => typeof i === 'string' && allowed.has(i),
            ),
          ),
        ]
      : [];
  const object = (x: unknown) =>
    x && typeof x === 'object' && !Array.isArray(x) ? Object.entries(x) : [];
  const visibility = Object.fromEntries(
    object(v.visibility).filter(
      ([id, show]) => allowed.has(id) && typeof show === 'boolean',
    ),
  ) as Record<string, boolean>;
  if (ids.length && ids.every((id) => visibility[id] === false))
    visibility[ids[0]!] = true;
  const sizing = Object.fromEntries(
    object(v.sizing).filter(
      ([id, size]) =>
        allowed.has(id) &&
        typeof size === 'number' &&
        Number.isFinite(size) &&
        size > 0,
    ),
  ) as Record<string, number>;
  const left = list(v.pinning?.left),
    right = list(v.pinning?.right).filter((id) => !left.includes(id));
  let query: SavedQuery | undefined;
  if (v.query !== undefined) {
    const q = v.query;
    if (
      !schema ||
      !q ||
      typeof q.search !== 'string' ||
      !Array.isArray(q.filters) ||
      !Array.isArray(q.sorting) ||
      !Number.isSafeInteger(q.pageSize) ||
      q.pageSize < 1
    )
      throw new Error('Invalid saved query');
    const preset = decodeFilterPresets(
      [{ id: v.id, name: v.name, filters: q.filters, advanced: q.advanced }],
      schema.filters,
      schema.advancedFields,
    )[0]!;
    const sorted = new Set<string>();
    const sorting = q.sorting.map((item) => {
      if (
        !item ||
        !schema.sortableIds.includes(item.id) ||
        typeof item.desc !== 'boolean' ||
        sorted.has(item.id)
      )
        throw new Error('Incompatible saved sorting');
      sorted.add(item.id);
      return { id: item.id, desc: item.desc };
    });
    query = {
      search: q.search,
      filters: preset.filters,
      advanced: preset.advanced,
      sorting,
      pageSize: q.pageSize,
    };
  }
  return {
    id: v.id,
    name: v.name.trim(),
    visibility,
    order: list(v.order),
    pinning: { left, right },
    sizing,
    grouping: list(v.grouping),
    view: v.view,
    ...(query ? { query } : {}),
  };
}
