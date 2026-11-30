import { sameValue } from './property-model.ts';
import { parseDecimal } from '../forms/model.ts';
import { parseStamp } from '../forms/calendar-model.ts';
export type GridEditor =
  'text' | 'number' | 'date' | 'select' | 'boolean' | 'color';
export type GridColumn<T> = {
  id: string;
  label: string;
  editor?: GridEditor;
  read: (row: T) => string;
  write?: (row: T, value: string) => T;
  options?: readonly { value: string; label: string }[];
};
export type GridChange = { rowId: string; columnId: string; value: string };
export function applyGridChanges<T>(
  rows: readonly T[],
  columns: readonly GridColumn<T>[],
  getId: (row: T) => string,
  changes: readonly GridChange[],
  validate?: (row: T) => T,
): T[] {
  const ids = new Map<string, number>();
  rows.forEach((row, i) => {
    const id = getId(row);
    if (ids.has(id)) throw new Error('Duplicate row identity');
    ids.set(id, i);
  });
  const fields = new Map(columns.map((c) => [c.id, c]));
  if (fields.size !== columns.length)
    throw new Error('Duplicate column identity');
  const next = [...rows],
    changed = new Set<number>();
  for (const change of changes) {
    const i = ids.get(change.rowId),
      column = fields.get(change.columnId);
    if (i === undefined || !column?.write)
      throw new Error('Cell is unavailable or read-only');
    validateCellText(column, change.value);
    next[i] = column.write(next[i]!, change.value);
    if (getId(next[i]!) !== change.rowId)
      throw new Error('Row identity cannot change');
    changed.add(i);
  }
  if (validate)
    for (const index of changed) {
      const originalId = getId(next[index]!);
      next[index] = validate(next[index]!);
      if (getId(next[index]!) !== originalId)
        throw new Error('Row identity cannot change during validation');
    }
  return next;
}
export function rangeChanges<T>(
  rows: readonly T[],
  columns: readonly GridColumn<T>[],
  getId: (row: T) => string,
  a: [number, number],
  b: [number, number],
  value: string,
): GridChange[] {
  const changes: GridChange[] = [];
  for (let r = Math.min(a[0], b[0]); r <= Math.max(a[0], b[0]); r++)
    for (let c = Math.min(a[1], b[1]); c <= Math.max(a[1], b[1]); c++) {
      const row = rows[r],
        col = columns[c];
      if (!row || !col) throw new Error('Selection is outside the data');
      changes.push({ rowId: getId(row), columnId: col.id, value });
    }
  return changes;
}
export function pasteGrid<T>(
  rows: readonly T[],
  columns: readonly GridColumn<T>[],
  getId: (row: T) => string,
  anchor: [number, number],
  text: string,
): GridChange[] {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/\n$/, '')
    .split('\n')
    .flatMap((line, r) =>
      line.split('\t').map((value, c) => {
        const row = rows[r + anchor[0]],
          col = columns[c + anchor[1]];
        if (!row || !col) throw new Error('Pasted range exceeds the grid');
        return { rowId: getId(row), columnId: col.id, value };
      }),
    );
}

export function validateCellText(
  column: {
    label: string;
    editor?: GridEditor;
    options?: readonly { value: string }[];
  },
  value: string,
) {
  if (
    ((column.editor === 'select' || column.options) &&
      !column.options?.some((o) => o.value === value)) ||
    (column.editor === 'number' && parseDecimal(value) === undefined) ||
    (column.editor === 'boolean' && !['true', 'false'].includes(value)) ||
    (column.editor === 'date' && value !== '' && !parseStamp(value))
  )
    throw new Error(`Invalid value for ${column.label}`);
}
/** Apply only the edited scope to the latest collection. Never replace unrelated records or overwrite a stale row. */
export function mergeGridScope<T>(
  current: readonly T[],
  before: readonly T[],
  after: readonly T[],
  getId: (row: T) => string,
): T[] {
  const existing = new Map(current.map((row) => [getId(row), row])),
    previous = new Map(before.map((row) => [getId(row), row])),
    next = new Map(after.map((row) => [getId(row), row]));
  if (
    existing.size !== current.length ||
    previous.size !== before.length ||
    next.size !== after.length ||
    previous.size !== next.size
  )
    throw new Error('Invalid batch identities');
  for (const [id, row] of previous) {
    if (!existing.has(id) || !next.has(id) || !sameValue(existing.get(id), row))
      throw new Error('Batch data changed outside this view');
  }
  return current.map((row) => next.get(getId(row)) ?? row);
}
