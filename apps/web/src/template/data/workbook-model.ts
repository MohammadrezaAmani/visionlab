import { decodeSheetLayout, type SheetLayout } from './worksheet-model.ts';
export type Matrix = string[][];
export type Worksheet = {
  id: string;
  name: string;
  cells: Matrix;
  layout?: SheetLayout;
};
export type LocalWorkbook = { active: string; sheets: Worksheet[] };
export type History<T> = { past: T[]; present: T; future: T[] };
export function validSheetName(
  name: string,
  book: LocalWorkbook,
  except?: string,
): boolean {
  return (
    !!name.trim() &&
    name.trim().length <= 31 &&
    !/[\\/?:*\[\]]/.test(name) &&
    !/^'|'$/.test(name.trim()) &&
    !book.sheets.some(
      (s) =>
        s.id !== except && s.name.toLowerCase() === name.trim().toLowerCase(),
    )
  );
}
export function decodeWorkbook(value: unknown): LocalWorkbook {
  if (!value || typeof value !== 'object') throw new Error('Invalid workbook');
  const b = value as LocalWorkbook;
  if (
    !Array.isArray(b.sheets) ||
    !b.sheets.length ||
    typeof b.active !== 'string'
  )
    throw new Error('Invalid workbook');
  const seen = new Set<string>();
  for (const s of b.sheets) {
    if (
      !s ||
      typeof s.id !== 'string' ||
      !s.id ||
      seen.has(s.id) ||
      typeof s.name !== 'string' ||
      !validSheetName(s.name, b, s.id) ||
      !Array.isArray(s.cells) ||
      !s.cells.length ||
      s.cells.some(
        (r) => !Array.isArray(r) || r.some((v) => typeof v !== 'string'),
      )
    )
      throw new Error('Invalid worksheet');
    seen.add(s.id);
  }
  if (!seen.has(b.active)) throw new Error('Active worksheet missing');
  return {
    active: b.active,
    sheets: b.sheets.map((s) => ({
      id: s.id,
      name: s.name,
      cells: s.cells.map((row) => [...row]),
      ...(s.layout === undefined
        ? {}
        : { layout: decodeSheetLayout(s.layout, s.cells) }),
    })),
  };
}
export function pushHistory<T>(
  history: History<T>,
  present: T,
  limit = 50,
): History<T> {
  if (Object.is(history.present, present)) return history;
  return {
    past: limit > 0 ? [...history.past, history.present].slice(-limit) : [],
    present,
    future: [],
  };
}
export function undoHistory<T>(history: History<T>): History<T> {
  return history.past.length
    ? {
        past: history.past.slice(0, -1),
        present: history.past.at(-1)!,
        future: [history.present, ...history.future],
      }
    : history;
}
export function redoHistory<T>(history: History<T>): History<T> {
  return history.future.length
    ? {
        past: [...history.past, history.present],
        present: history.future[0]!,
        future: history.future.slice(1),
      }
    : history;
}
