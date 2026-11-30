import { filterOptions, type Option } from './select-model.ts';
export function normalizeLocale(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return;
  try {
    return Intl.getCanonicalLocales(value.trim())[0];
  } catch {
    return;
  }
}
export function localeOptions(
  codes: readonly string[],
  locale: string,
): Option[] {
  const names = new Intl.DisplayNames([locale], { type: 'language' }),
    result: Option[] = [];
  const seen = new Set<string>();
  for (const code of codes) {
    const value = normalizeLocale(code);
    if (!value || seen.has(value)) continue;
    seen.add(value);
    result.push({ value, label: names.of(value) ?? value });
  }
  return result.sort((a, b) => a.label.localeCompare(b.label, locale));
}
/** Generic families are CSS keywords; all other families are quoted as data. */
const generics = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
  'ui-rounded',
  'emoji',
  'math',
  'fangsong',
]);
export function fontFamilyCSS(name: string): string {
  return generics.has(name)
    ? name
    : `"${name.replace(/[\\"\n\r\f]/g, (c) => `\\${c.codePointAt(0)!.toString(16)} `)}"`;
}
export function fontOptions(
  names: readonly string[],
  locale: string,
): Option[] {
  return [
    ...new Set(
      names
        .map((n) => n.trim())
        .filter((n) => n.length && !/[\x00-\x1f\x7f]/.test(n)),
    ),
  ]
    .sort((a, b) => a.localeCompare(b, locale))
    .map((value) => ({ value, label: value }));
}
export function suggestionOptions(
  options: readonly Option[],
  query: string,
  locale: string,
): Option[] {
  // Disabled options may be shown but can never be committed. Exact matches rank first.
  const normalized = query.trim().toLocaleLowerCase(locale);
  return filterOptions(options, query, locale).sort(
    (a, b) =>
      Number(
        b.value.toLocaleLowerCase(locale) === normalized ||
          b.label.toLocaleLowerCase(locale) === normalized,
      ) -
      Number(
        a.value.toLocaleLowerCase(locale) === normalized ||
          a.label.toLocaleLowerCase(locale) === normalized,
      ),
  );
}
