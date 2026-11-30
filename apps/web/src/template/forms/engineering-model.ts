import { asciiDigits, parseDecimal } from './model.ts';
import { normalizeIP, normalizeMAC } from './special-model.ts';

export type IPNumber = { family: 4 | 6; bits: 32 | 128; number: bigint };
export function ipNumber(raw: string): IPNumber | undefined {
  const ip = normalizeIP(raw);
  if (!ip) return;
  if (!ip.includes(':'))
    return {
      family: 4,
      bits: 32,
      number: ip.split('.').reduce((n, b) => (n << 8n) | BigInt(b), 0n),
    };
  const halves = ip.split('::'),
    left = halves[0] ? halves[0].split(':') : [],
    right = halves[1] ? halves[1].split(':') : [];
  const parts = [
    ...left,
    ...(Array(halves.length === 2 ? 8 - left.length - right.length : 0).fill(
      '0',
    ) as string[]),
    ...right,
  ];
  return {
    family: 6,
    bits: 128,
    number: parts.reduce((n, b) => (n << 16n) | BigInt(`0x${b}`), 0n),
  };
}
export function formatIP(number: bigint, family: 4 | 6): string {
  const bits = family === 4 ? 32 : 128;
  if (number < 0n || number >= 1n << BigInt(bits))
    throw new RangeError('Address out of range');
  const size = family === 4 ? 8 : 16,
    mask = (1n << BigInt(size)) - 1n;
  const parts = Array.from({ length: bits / size }, (_, i) =>
    ((number >> BigInt(bits - size * (i + 1))) & mask).toString(
      family === 4 ? 10 : 16,
    ),
  );
  return normalizeIP(parts.join(family === 4 ? '.' : ':'))!;
}
export function parseCIDR(raw: string) {
  const match = /^(.+)\/(\d{1,3})$/.exec(asciiDigits(raw.trim()));
  if (!match) return;
  const ip = ipNumber(match[1]!),
    prefix = Number(match[2]);
  if (!ip || prefix > ip.bits) return;
  const host = BigInt(ip.bits - prefix),
    count = 1n << host,
    network = (ip.number >> host) << host;
  return {
    family: ip.family,
    prefix,
    address: formatIP(ip.number, ip.family),
    network: formatIP(network, ip.family),
    last: formatIP(network + count - 1n, ip.family),
    count: count.toString(),
    canonical: `${formatIP(network, ip.family)}/${prefix}`,
    hostBitsSet: network !== ip.number,
  };
}
export type IPRange = { start: string; end: string };
export function parseIPRange(raw: unknown) {
  if (!raw || typeof raw !== 'object') return;
  const { start, end } = raw as Partial<IPRange>;
  if (typeof start !== 'string' || typeof end !== 'string') return;
  const a = ipNumber(start),
    b = ipNumber(end);
  if (!a || !b || a.family !== b.family || a.number > b.number) return;
  return {
    start: formatIP(a.number, a.family),
    end: formatIP(b.number, b.family),
    family: a.family,
    count: (b.number - a.number + 1n).toString(),
  };
}
export type MACFormat = 'colon' | 'hyphen' | 'dot' | 'plain';
export function formatMAC(raw: string, format: MACFormat, uppercase = false) {
  const canonical = normalizeMAC(raw);
  if (!canonical) return;
  const flat = canonical.replaceAll(':', '');
  const result =
    format === 'colon'
      ? canonical
      : format === 'hyphen'
        ? canonical.replaceAll(':', '-')
        : format === 'dot'
          ? flat.match(/.{4}/g)!.join('.')
          : flat;
  return uppercase ? result.toUpperCase() : result;
}
/** Explicit bound for the non-virtualized interactive matrix editor. */
export const matrixEditorLimit = 100;
export type NumericDraft = number | string | null;
export type NumberMatrix = NumericDraft[][];
export type NumberVector = NumericDraft[];
export function finiteDraft(raw: unknown): number | undefined {
  return typeof raw === 'number' && Number.isFinite(raw)
    ? raw
    : typeof raw === 'string'
      ? parseDecimal(raw)
      : undefined;
}
export function matrixValue(
  raw: unknown,
  rows?: number,
  columns?: number,
): number[][] | undefined {
  if (
    !Array.isArray(raw) ||
    !raw.length ||
    (rows !== undefined && raw.length !== rows)
  )
    return;
  const width = columns ?? (Array.isArray(raw[0]) ? raw[0].length : 0);
  if (!width) return;
  const result: number[][] = [];
  for (const row of raw) {
    if (!Array.isArray(row) || row.length !== width) return;
    const values: number[] = [];
    for (const cell of row) {
      const n = finiteDraft(cell);
      if (n === undefined) return;
      values.push(n);
    }
    result.push(values);
  }
  return result;
}
export function vectorValue(
  raw: unknown,
  length?: number,
): number[] | undefined {
  if (
    !Array.isArray(raw) ||
    !raw.length ||
    (length !== undefined && raw.length !== length)
  )
    return;
  return matrixValue([raw], 1, length)?.[0];
}
export function resizeMatrix(
  value: NumberMatrix,
  rows: number,
  columns: number,
): NumberMatrix {
  if (
    !Number.isSafeInteger(rows) ||
    !Number.isSafeInteger(columns) ||
    rows < 1 ||
    columns < 1
  )
    throw new RangeError('Invalid dimensions');
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: columns }, (_, c) => value[r]?.[c] ?? null),
  );
}
export function transposeMatrix(value: NumberMatrix): NumberMatrix {
  const width = value[0]?.length ?? 0;
  if (!width || value.some((r) => r.length !== width))
    throw new Error('Invalid matrix');
  return Array.from({ length: width }, (_, c) =>
    value.map((r) => r[c] ?? null),
  );
}
export type Rational = { numerator: string; denominator: string };
export function rationalValue(raw: unknown): Rational | undefined {
  if (!raw || typeof raw !== 'object') return;
  const { numerator, denominator } = raw as Partial<Rational>;
  if (typeof numerator !== 'string' || typeof denominator !== 'string') return;
  const a = asciiDigits(numerator.trim()),
    b = asciiDigits(denominator.trim());
  if (!/^[+-]?\d+$/.test(a) || !/^[+-]?\d+$/.test(b)) return;
  let n = BigInt(a),
    d = BigInt(b);
  if (d === 0n) return;
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  let x = n < 0n ? -n : n,
    y = d;
  while (y) {
    const r = x % y;
    x = y;
    y = r;
  }
  return { numerator: (n / x).toString(), denominator: (d / x).toString() };
}
export function normalizeWebURL(
  raw: string,
  protocols: readonly string[] = ['https:', 'http:'],
): string | undefined {
  try {
    const url = new URL(raw.trim());
    if (
      !protocols.includes(url.protocol) ||
      !url.hostname ||
      url.username ||
      url.password
    )
      return;
    return url.href;
  } catch {
    return;
  }
}
export function normalizeEmail(raw: string): string | undefined {
  const value = raw.trim();
  if (value.length > 254 || /\s/.test(value)) return;
  const at = value.lastIndexOf('@'),
    local = value.slice(0, at),
    domain = value.slice(at + 1);
  if (
    at < 1 ||
    local.length > 64 ||
    !/^[A-Za-z0-9!#$%&'*+\-/=?^_`{|}~.]+$/.test(local) ||
    local.startsWith('.') ||
    local.endsWith('.') ||
    local.includes('..') ||
    !domain ||
    /[/:?#@%\\]/.test(domain)
  )
    return;
  try {
    const host = new URL(`https://${domain}`).hostname;
    const labels = host.split('.');
    if (
      labels.length < 2 ||
      labels.some((s) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(s)) ||
      /^\d+$/.test(labels.at(-1)!)
    )
      return;
    return `${local}@${host}`;
  } catch {
    return;
  }
}

export type Dimensions = {
  width: NumericDraft;
  height: NumericDraft;
  depth?: NumericDraft;
  unit: string;
};
export const dimensionScales: Readonly<Record<string, number>> = {
  mm: 0.001,
  cm: 0.01,
  m: 1,
  in: 0.0254,
  ft: 0.3048,
};
export function dimensionsValue(
  raw: unknown,
  threeDimensional = false,
): Dimensions | undefined {
  if (!raw || typeof raw !== 'object') return;
  const v = raw as Partial<Dimensions>;
  if (typeof v.unit !== 'string' || !Object.hasOwn(dimensionScales, v.unit))
    return;
  const width = finiteDraft(v.width),
    height = finiteDraft(v.height),
    depth = finiteDraft(v.depth);
  if (
    width === undefined ||
    height === undefined ||
    width <= 0 ||
    height <= 0 ||
    (threeDimensional && (depth === undefined || depth <= 0)) ||
    (v.depth !== undefined && (depth === undefined || depth <= 0))
  )
    return;
  return {
    width,
    height,
    unit: v.unit,
    ...(depth === undefined ? {} : { depth }),
  };
}
export function convertDimensions(
  value: Dimensions,
  unit: string,
): Dimensions | undefined {
  if (
    !Object.hasOwn(dimensionScales, value.unit) ||
    !Object.hasOwn(dimensionScales, unit)
  )
    return;
  const from = dimensionScales[value.unit]!,
    to = dimensionScales[unit]!,
    next = { ...value, unit };
  for (const key of ['width', 'height', 'depth'] as const) {
    if (value[key] === undefined || value[key] === null || value[key] === '')
      continue;
    const n = finiteDraft(value[key]);
    if (n === undefined) return;
    const converted = (n * from) / to;
    if (!Number.isFinite(converted)) return;
    next[key] = Number(converted.toPrecision(15));
  }
  return next;
}
