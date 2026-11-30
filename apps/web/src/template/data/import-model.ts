import { transformText, type TransformMap } from './transfer-config.ts';
export type ImportReport = {
  rows: Record<string, string>[];
  issues: { row: number; message: string }[];
};
export function tabularText(value: unknown): string {
  if (value == null) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}
export function jsonTable(source: string): string[][] {
  const parsed: unknown = JSON.parse(source);
  if (
    !Array.isArray(parsed) ||
    !parsed.length ||
    parsed.some((row) => !row || typeof row !== 'object' || Array.isArray(row))
  )
    throw new Error('Expected an array of records');
  return recordsTable(parsed as Record<string, unknown>[]);
}
export function recordsTable(
  rows: readonly Record<string, unknown>[],
): string[][] {
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  if (!columns.length) throw new Error('No columns found');
  return [
    columns,
    ...rows.map((row) =>
      columns.map((key) =>
        Object.hasOwn(row, key) ? tabularText(row[key]) : '',
      ),
    ),
  ];
}
export function inspectImport(
  source: string[][],
  mapping: Record<string, number>,
  validate?: (row: Record<string, string>, index: number) => string | undefined,
  transforms: TransformMap = {},
): ImportReport {
  const rows: ImportReport['rows'] = [],
    issues: ImportReport['issues'] = [],
    width = source[0]?.length ?? 0,
    entries = Object.entries(mapping);
  if (
    !width ||
    !entries.length ||
    entries.some(([, i]) => !Number.isInteger(i) || i < 0 || i >= width)
  )
    return {
      rows,
      issues: [{ row: 1, message: 'Invalid or empty column mapping' }],
    };
  for (let i = 1; i < source.length; i++) {
    const row = source[i]!;
    if (row.length !== width) {
      issues.push({
        row: i + 1,
        message: `Expected ${width} columns; got ${row.length}`,
      });
      continue;
    }
    try {
      const mapped = Object.fromEntries(
        entries.map(([key, col]) => [
          key,
          transformText(
            row[col]!,
            Object.hasOwn(transforms, key) ? transforms[key]! : [],
          ),
        ]),
      );
      const error = validate?.(mapped, i + 1);
      if (error) issues.push({ row: i + 1, message: error });
      else rows.push(mapped);
    } catch (e) {
      issues.push({
        row: i + 1,
        message: e instanceof Error ? e.message : String(e),
      });
    }
  }
  return { rows, issues };
}
export type MergeMode = 'append' | 'skip' | 'upsert';
export function mergeRecords<T>(
  existing: readonly T[],
  incoming: readonly T[],
  mode: MergeMode,
  key: (row: T) => string,
  merge: (old: T, next: T) => T,
): T[] {
  if (mode === 'append') return [...existing, ...incoming];
  const result = [...existing],
    positions = new Map<string, number>();
  existing.forEach((row, i) => {
    const id = key(row);
    if (!id || positions.has(id)) throw new Error('Invalid existing identity');
    positions.set(id, i);
  });
  for (const row of incoming) {
    const id = key(row);
    if (!id) throw new Error('Missing imported identity');
    const pos = positions.get(id);
    if (pos === undefined) {
      positions.set(id, result.length);
      result.push(row);
    } else if (mode === 'upsert') {
      const next = merge(result[pos]!, row);
      if (key(next) !== id) throw new Error('Merge changed identity');
      result[pos] = next;
    }
  }
  return result;
}

export type ImportPlan<T> = {
  records: T[];
  added: number;
  updated: number;
  skipped: number;
};
/** A dry run and commit use the same plan. No mutation, ambiguous identities, or partial commits. */
export function planImport<T>(
  existing: readonly T[],
  incoming: readonly Record<string, string>[],
  mode: MergeMode,
  identity: (row: T) => string,
  sourceIdentity: (row: Record<string, string>) => string,
  convert: (row: Record<string, string>, previous: T | undefined) => T,
): ImportPlan<T> {
  const records = [...existing],
    result: ImportPlan<T> = { records, added: 0, updated: 0, skipped: 0 };
  const positions = new Map<string, number>(),
    ambiguous = new Set<string>(),
    seen = new Set<string>();
  if (mode !== 'append')
    existing.forEach((row, index) => {
      const id = identity(row);
      if (positions.has(id)) ambiguous.add(id);
      else positions.set(id, index);
    });
  for (const [index, row] of incoming.entries()) {
    try {
      if (mode === 'append') {
        records.push(convert(row, undefined));
        result.added++;
        continue;
      }
      const id = sourceIdentity(row);
      if (!id) throw new Error('Missing matching key');
      if (seen.has(id))
        throw new Error('Duplicate matching key in imported file');
      seen.add(id);
      if (ambiguous.has(id))
        throw new Error('Matching key is not unique in existing data');
      const position = positions.get(id);
      if (position !== undefined && mode === 'skip') {
        result.skipped++;
        continue;
      }
      const next = convert(
        row,
        position === undefined ? undefined : records[position],
      );
      if (identity(next) !== id) throw new Error('Import changed matching key');
      if (position === undefined) {
        positions.set(id, records.length);
        records.push(next);
        result.added++;
      } else {
        records[position] = next;
        result.updated++;
      }
    } catch (error) {
      throw new Error(
        `Row ${index + 2}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  return result;
}
