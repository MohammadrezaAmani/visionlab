import { asciiDigits } from './model.ts';
export type Unit = {
  id: string;
  label: string;
  dimension: string;
  scale: number;
  offset?: number;
};
export const measurementUnits: readonly Unit[] = [
  { id: 'mm', label: 'mm', dimension: 'length', scale: 0.001 },
  { id: 'cm', label: 'cm', dimension: 'length', scale: 0.01 },
  { id: 'm', label: 'm', dimension: 'length', scale: 1 },
  { id: 'km', label: 'km', dimension: 'length', scale: 1000 },
  { id: 'in', label: 'in', dimension: 'length', scale: 0.0254 },
  { id: 'ft', label: 'ft', dimension: 'length', scale: 0.3048 },
  { id: 'mg', label: 'mg', dimension: 'mass', scale: 0.000001 },
  { id: 'g', label: 'g', dimension: 'mass', scale: 0.001 },
  { id: 'kg', label: 'kg', dimension: 'mass', scale: 1 },
  { id: 'lb', label: 'lb', dimension: 'mass', scale: 0.45359237 },
  { id: 'mL', label: 'mL', dimension: 'volume', scale: 0.000001 },
  { id: 'L', label: 'L', dimension: 'volume', scale: 0.001 },
  { id: 'm3', label: 'm³', dimension: 'volume', scale: 1 },
  { id: 'K', label: 'K', dimension: 'temperature', scale: 1 },
  { id: 'C', label: '°C', dimension: 'temperature', scale: 1, offset: 273.15 },
  {
    id: 'F',
    label: '°F',
    dimension: 'temperature',
    scale: 5 / 9,
    offset: 273.15 - (32 * 5) / 9,
  },
  { id: 's', label: 's', dimension: 'time', scale: 1 },
  { id: 'min', label: 'min', dimension: 'time', scale: 60 },
  { id: 'h', label: 'h', dimension: 'time', scale: 3600 },
];
export type Quantity = { value: number | string | null; unit: string };
export function convertQuantity(
  value: number,
  from: Unit,
  to: Unit,
): number | undefined {
  if (
    from.dimension !== to.dimension ||
    !Number.isFinite(value) ||
    !Number.isFinite(from.scale) ||
    !Number.isFinite(to.scale) ||
    from.scale <= 0 ||
    to.scale <= 0
  )
    return;
  const result =
    (value * from.scale + (from.offset ?? 0) - (to.offset ?? 0)) / to.scale;
  return Number.isFinite(result) ? Number(result.toPrecision(15)) : undefined;
}
export function validQuantity(
  value: unknown,
  units: readonly Unit[],
): value is { value: number; unit: string } {
  if (!value || typeof value !== 'object') return false;
  const q = value as Partial<Quantity>;
  return (
    typeof q.value === 'number' &&
    Number.isFinite(q.value) &&
    units.some((u) => u.id === q.unit)
  );
}
export type Money = { amount: string; currency: string };
export function currencyDigits(currency: string): number | undefined {
  if (
    !/^[A-Z]{3}$/.test(currency) ||
    !Intl.supportedValuesOf('currency').includes(currency)
  )
    return;
  return new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
  }).resolvedOptions().maximumFractionDigits;
}
export function normalizeMoney(value: unknown): Money | undefined {
  if (!value || typeof value !== 'object') return;
  const { amount, currency } = value as Partial<Money>;
  if (typeof amount !== 'string' || typeof currency !== 'string') return;
  const digits = currencyDigits(currency);
  if (digits === undefined) return;
  const match = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(
    asciiDigits(amount.trim()).replaceAll('٫', '.'),
  );
  if (!match) return;
  const fraction = match[3] ?? '';
  if (fraction.length > digits) return;
  const whole = match[2]!.replace(/^0+(?=\d)/, '');
  const sign = match[1] === '-' && /[1-9]/.test(whole + fraction) ? '-' : '';
  return {
    currency,
    amount: sign + whole + (digits ? '.' + fraction.padEnd(digits, '0') : ''),
  };
}
/** # digit, A letter, * alphanumeric; other characters are literals. */
export function formatMask(
  raw: string,
  mask: string,
): { value: string; complete: boolean } {
  const rules: Record<string, RegExp> = {
    '#': /\d/u,
    A: /\p{L}/u,
    '*': /[\p{L}\d]/u,
  };
  const input = Array.from(asciiDigits(raw));
  let cursor = 0,
    value = '',
    complete = true;
  for (const token of mask) {
    const rule = rules[token];
    if (!rule) {
      if (input[cursor] === token) cursor++;
      if (cursor < input.length) value += token;
      continue;
    }
    const next = input[cursor];
    if (next === undefined || !rule.test(next)) {
      complete = false;
      break;
    }
    value += next;
    cursor++;
  }
  return { value, complete: complete && cursor === input.length };
}
