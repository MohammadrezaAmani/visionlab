export function gridColumns(
  width: number,
  count: number,
  minimum: number,
  gap: number,
) {
  if (
    !Number.isFinite(width) ||
    !Number.isSafeInteger(count) ||
    count < 0 ||
    !Number.isFinite(minimum) ||
    minimum <= 0 ||
    !Number.isFinite(gap) ||
    gap < 0
  )
    throw new Error('Invalid grid geometry');
  return Math.max(
    1,
    Math.min(
      count || 1,
      Math.floor((Math.max(0, width) + gap) / (minimum + gap)),
    ),
  );
}
export function gridRowRange(index: number, columns: number, count: number) {
  if (
    !Number.isSafeInteger(index) ||
    index < 0 ||
    !Number.isSafeInteger(columns) ||
    columns < 1 ||
    !Number.isSafeInteger(count) ||
    count < 0
  )
    throw new Error('Invalid grid row');
  const start = Math.min(count, index * columns);
  return { start, end: Math.min(count, start + columns) };
}
