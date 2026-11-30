import { DelimitedParser, type Delimiter } from './delimited-import.ts';
export type FilterValue =
  | {
      kind: 'text';
      value: string;
    }
  | {
      kind: 'set';
      values: string[];
    }
  | {
      kind: 'number' | 'date';
      min: string;
      max: string;
    };
export function matchesFilter(value: unknown, filter: FilterValue): boolean {
  if (filter.kind === 'text')
    return String(value ?? '')
      .toLocaleLowerCase()
      .includes(filter.value.trim().toLocaleLowerCase());
  if (filter.kind === 'set')
    return !filter.values.length || filter.values.includes(String(value ?? ''));
  if (!filter.min && !filter.max) return true;
  if (value === null || value === undefined || value === '') return false;
  const parse = (v: unknown) => {
    if (filter.kind === 'number') {
      if (typeof v === 'number') return v;
      if (
        typeof v !== 'string' ||
        !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(v.trim())
      )
        return NaN;
      return Number(v);
    }
    if (v instanceof Date) return v.getTime();
    if (typeof v !== 'string') return NaN;
    const parsed = Date.parse(v);
    return /^\d{4}-\d{2}-\d{2}$/.test(v) &&
      Number.isFinite(parsed) &&
      new Date(parsed).toISOString().slice(0, 10) !== v
      ? NaN
      : parsed;
  };
  const actual = parse(value);
  const min = filter.min ? parse(filter.min) : -Infinity;
  // Date-only upper bounds include the entire day.
  const max = filter.max
    ? parse(filter.max) +
      (filter.kind === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(filter.max)
        ? 86399999
        : 0)
    : Infinity;
  return Number.isFinite(actual) && actual >= min && actual <= max;
}
export function csvCell(value: unknown): string {
  let text =
    value == null
      ? ''
      : typeof value === 'object'
        ? JSON.stringify(value)
        : String(value);
  // Prevent spreadsheet formula injection from untrusted text, not numeric values.
  if (typeof value === 'string' && /^[\s\uFEFF]*[=+\-@\t\r]/.test(text))
    text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
export function encodeCSV(headers: string[], rows: unknown[][]): string {
  return (
    '\uFEFF' +
    [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')
  );
}
export function parseCSV(
  source: string,
  delimiter: Delimiter = ',',
): string[][] {
  const parser = new DelimitedParser(delimiter);
  return [...parser.push(source), ...parser.finish()];
}
export function mapCSV(
  rows: string[][],
  mapping: Record<string, number>,
): Record<string, string>[] {
  if (!rows.length) return [];
  return rows.slice(1).map((row, i) => {
    if (row.length !== rows[0]!.length)
      throw new Error(`CSV row ${i + 2}: expected ${rows[0]!.length} columns`);
    return Object.fromEntries(
      Object.entries(mapping).map(([key, index]) => {
        if (!Number.isInteger(index) || index < 0 || index >= row.length)
          throw new Error(`Invalid mapping: ${key}`);
        return [key, row[index]!];
      }),
    );
  });
}
