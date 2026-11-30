import type { FilterValue } from './model.ts';
import { asciiDigits, parseDecimal } from '../forms/model.ts';
import { parseStamp } from '../forms/calendar-model.ts';

export type FilterEntry = { id: string; value: unknown };
export type FilterIssue = 'invalid-number' | 'invalid-date' | 'reversed-range';

export function replaceFilter(
  filters: readonly FilterEntry[],
  id: string,
  value?: FilterValue,
): FilterEntry[] {
  const rest = filters.filter((filter) => filter.id !== id);
  if (
    !value ||
    (value.kind === 'text'
      ? !value.value.trim()
      : value.kind === 'set'
        ? !value.values.length
        : !value.min.trim() && !value.max.trim())
  )
    return rest;
  return [...rest, { id, value }];
}

/** Validate only the editable typed filters; preserve other controlled filters. */
export function validateFilter(value: FilterValue): FilterIssue | undefined {
  if (value.kind !== 'date' && value.kind !== 'number') return;
  const parse =
    value.kind === 'date'
      ? (v: string) => parseStamp(v)?.getTime()
      : parseDecimal;
  const min = value.min.trim() ? parse(value.min) : undefined;
  const max = value.max.trim() ? parse(value.max) : undefined;
  if (
    (value.min.trim() && min === undefined) ||
    (value.max.trim() && max === undefined)
  )
    return value.kind === 'date' ? 'invalid-date' : 'invalid-number';
  if (min !== undefined && max !== undefined && min > max)
    return 'reversed-range';
}

export function normalizeFilter(value: FilterValue): FilterValue {
  if (value.kind === 'text') return { ...value, value: value.value.trim() };
  if (value.kind === 'set')
    return { ...value, values: [...new Set(value.values)] };
  return {
    ...value,
    min: asciiDigits(value.min.trim()),
    max: asciiDigits(value.max.trim()),
  };
}

export function isTypedFilter(value: unknown): value is FilterValue {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return v.kind === 'text'
    ? typeof v.value === 'string'
    : v.kind === 'set'
      ? Array.isArray(v.values) &&
        v.values.every((item) => typeof item === 'string')
      : (v.kind === 'number' || v.kind === 'date') &&
        typeof v.min === 'string' &&
        typeof v.max === 'string';
}
