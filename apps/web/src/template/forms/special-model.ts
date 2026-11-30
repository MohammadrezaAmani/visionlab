import { parseDecimal, asciiDigits } from './model.ts';

export function normalizeIPv4(input: string): string | undefined {
  const parts = input.split('.');
  if (
    parts.length !== 4 ||
    parts.some((p) => !/^(?:0|[1-9]\d{0,2})$/.test(p) || Number(p) > 255)
  )
    return;
  return parts.map((p) => String(Number(p))).join('.');
}
export function normalizeIP(input: string): string | undefined {
  let value = asciiDigits(input.trim()).toLowerCase();
  const ipv4 = normalizeIPv4(value);
  if (ipv4) return ipv4;
  if (!value.includes(':') || value.includes('%')) return;
  if (value.includes('.')) {
    const split = value.lastIndexOf(':');
    const tail = normalizeIPv4(value.slice(split + 1));
    if (!tail) return;
    const bytes = tail.split('.').map(Number);
    value =
      value.slice(0, split + 1) +
      ((bytes[0]! << 8) | bytes[1]!).toString(16) +
      ':' +
      ((bytes[2]! << 8) | bytes[3]!).toString(16);
  }
  const double = value.split('::');
  if (double.length > 2) return;
  const left = double[0] ? double[0].split(':') : [];
  const right = double[1] ? double[1].split(':') : [];
  if ([...left, ...right].some((p) => !/^(?:[0-9a-f]{1,4})$/.test(p))) return;
  const count = left.length + right.length;
  if (
    (double.length === 1 && count !== 8) ||
    (double.length === 2 && count >= 8)
  )
    return;
  const parts = [
    ...left,
    ...(Array(double.length === 2 ? 8 - count : 0).fill('0') as string[]),
    ...right,
  ].map((p) => parseInt(p, 16).toString(16));
  let start = -1,
    length = 1;
  for (let i = 0; i < parts.length;) {
    if (parts[i] !== '0') {
      i++;
      continue;
    }
    let end = i;
    while (parts[end] === '0') end++;
    if (end - i > length) {
      start = i;
      length = end - i;
    }
    i = end;
  }
  return start < 0
    ? parts.join(':')
    : `${parts.slice(0, start).join(':')}::${parts.slice(start + length).join(':')}`;
}
export function normalizeMAC(input: string): string | undefined {
  const value = input.trim().toLowerCase();
  if (
    !/^(?:[\da-f]{12}|[\da-f]{2}(?::[\da-f]{2}){5}|[\da-f]{2}(?:-[\da-f]{2}){5}|[\da-f]{4}(?:\.[\da-f]{4}){2})$/.test(
      value,
    )
  )
    return;
  return value
    .replace(/[:.\-]/g, '')
    .match(/.{2}/g)
    ?.join(':');
}
export type Coordinates = {
  latitude: number | string | null;
  longitude: number | string | null;
};
export function validCoordinates(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<Coordinates>;
  const n = (x: unknown) =>
    typeof x === 'number' && Number.isFinite(x)
      ? x
      : typeof x === 'string'
        ? parseDecimal(x)
        : undefined;
  const lat = n(v.latitude),
    lon = n(v.longitude);
  return (
    lat !== undefined &&
    lon !== undefined &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}
export const durationUnits = {
  seconds: 1,
  minutes: 60,
  hours: 3600,
  days: 86400,
} as const;
export type DurationUnit = keyof typeof durationUnits;
export function durationSeconds(
  value: unknown,
  unit: DurationUnit,
): number | undefined {
  const n =
    typeof value === 'number'
      ? value
      : typeof value === 'string'
        ? parseDecimal(value)
        : undefined;
  if (n === undefined || !Number.isFinite(n) || n < 0) return;
  const seconds = n * durationUnits[unit];
  return Number.isFinite(seconds) ? seconds : undefined;
}
export type JSONResult =
  { ok: true; value: unknown } | { ok: false; error: string };
export function parseJSON(text: string): JSONResult {
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
