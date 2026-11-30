export type Option = {
  value: string;
  label: string;
  group?: string;
  disabled?: boolean;
};
export type SelectRow = { key: string; option?: Option; group?: string };
export type OptionPage = { options: Option[]; nextCursor?: string | null };
export function filterOptions(
  options: readonly Option[],
  query: string,
  locale: string,
): Option[] {
  const fold = (s: string) =>
    s
      .normalize('NFKC')
      .replace(/[يى]/g, 'ی')
      .replace(/ك/g, 'ک')
      .toLocaleLowerCase(locale);
  const terms = fold(query).trim().split(/\s+/).filter(Boolean);
  return [...new Map(options.map((o) => [o.value, o])).values()]
    .filter((o) =>
      terms.every((term) =>
        fold(`${o.label} ${o.value} ${o.group ?? ''}`).includes(term),
      ),
    )
    .sort((a, b) => (a.group ?? '').localeCompare(b.group ?? '', locale));
}
export function optionRows(options: readonly Option[]): SelectRow[] {
  const rows: SelectRow[] = [];
  let group: string | undefined;
  for (const option of options) {
    if (option.group && option.group !== group)
      rows.push({ key: `group:${rows.length}`, group: option.group });
    rows.push({ key: `option:${option.value}`, option });
    group = option.group;
  }
  return rows;
}
/** Always render a first window, including the initial portal render with no measured viewport. */
export function optionWindow(
  count: number,
  scrollTop: number,
  viewport: number,
  rowHeight: number,
  overscan = 5,
) {
  const height = Math.max(1, rowHeight);
  const visible = Math.max(
    1,
    Math.ceil((viewport > 0 ? viewport : 300) / height),
  );
  const first = Math.min(
    Math.max(0, count - visible),
    Math.max(0, Math.floor(scrollTop / height)),
  );
  return {
    start: Math.max(0, first - overscan),
    end: Math.min(count, first + visible + overscan + 1),
  };
}
export function nextOption(
  rows: readonly SelectRow[],
  current: number,
  delta: 1 | -1,
): number {
  for (let i = current + delta; i >= 0 && i < rows.length; i += delta)
    if (rows[i]?.option && !rows[i]?.option?.disabled) return i;
  return -1;
}
export function updateSelection(
  value: readonly string[],
  option: Option,
  multiple: boolean,
  maximum = Infinity,
): string[] {
  if (option.disabled) return [...value];
  if (!multiple) return [option.value];
  if (value.includes(option.value))
    return value.filter((v) => v !== option.value);
  return value.length >= maximum ? [...value] : [...value, option.value];
}
export function mergeOptionPages(
  current: readonly Option[],
  incoming: readonly Option[],
): Option[] {
  return [
    ...new Map(
      [...current, ...incoming].map((option) => [option.value, option]),
    ).values(),
  ];
}
/** Only existing, enabled options may be transferred; preserve ordering and unknown selections. */
export function transferSelection(
  value: readonly string[],
  options: readonly Option[],
  ids: readonly string[],
  side: 'add' | 'remove',
  maximum = Infinity,
): string[] {
  const enabled = new Set(
      options.filter((o) => !o.disabled).map((o) => o.value),
    ),
    selected = new Set(value),
    requested = [...new Set(ids)].filter((id) => enabled.has(id));
  if (side === 'remove') {
    for (const id of requested) selected.delete(id);
  } else
    for (const id of requested) {
      if (selected.size >= maximum) break;
      selected.add(id);
    }
  return [...selected];
}
