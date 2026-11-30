import { addDays, dateStamp, parseStamp } from './calendar-model.ts';
import { validTemporalValue } from './temporal-model.ts';

export type ZonedDateTime = { local: string; zone: string; instant: string };
export type ZonedRange = { start: ZonedDateTime; end: ZonedDateTime };
export type WallTimeResolution = {
  kind: 'invalid' | 'gap' | 'unique' | 'overlap';
  instants: string[];
};
const DAY = 86_400_000;
const MINUTE = 60_000;
const localPattern = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/;
function wallEpoch(local: string): number | undefined {
  if (
    !localPattern.test(local) ||
    !parseStamp(local.slice(0, 10)) ||
    local.startsWith('0000')
  )
    return;
  return Date.parse(`${local}:00Z`);
}
function zoneFormatter(zone: string) {
  if (!zone || /^[+-]/.test(zone))
    throw new RangeError('Expected an IANA time zone');
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    calendar: 'gregory',
    numberingSystem: 'latn',
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}
function wallParts(format: Intl.DateTimeFormat, epoch: number): string {
  const parts = Object.fromEntries(
    format.formatToParts(epoch).map((part) => [part.type, part.value]),
  );
  return `${parts.year!.padStart(4, '0')}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
}
/** Find actual matching instants, rather than silently shifting a gap or guessing a fold.
 * Probe offsets around the requested wall date; second-level historic offsets are preserved.
 * Intl supplies the device's own IANA database. No bundled or invented offset table. */
export function resolveWallTime(
  local: string,
  zone: string,
): WallTimeResolution {
  const wall = wallEpoch(local);
  if (wall === undefined) return { kind: 'invalid', instants: [] };
  let format: Intl.DateTimeFormat;
  try {
    format = zoneFormatter(zone);
  } catch {
    return { kind: 'invalid', instants: [] };
  }
  const offsets = new Set<number>();
  // Covers both sides of normal DST transitions and date-line moves, including non-hour shifts.
  for (let delta = -2 * DAY; delta <= 2 * DAY; delta += 3 * 60 * MINUTE) {
    const epoch = wall + delta;
    const projected = Date.parse(`${wallParts(format, epoch)}Z`);
    if (Number.isFinite(projected)) offsets.add(projected - epoch);
  }
  const instants = [...offsets]
    .map((offset) => wall - offset)
    .filter((epoch) => wallParts(format, epoch) === `${local}:00`)
    .sort((a, b) => a - b)
    .map((epoch) => new Date(epoch).toISOString());
  return {
    kind:
      instants.length === 0
        ? 'gap'
        : instants.length === 1
          ? 'unique'
          : 'overlap',
    instants,
  };
}
export function normalizeZoned(value: unknown): ZonedDateTime | undefined {
  if (!value || typeof value !== 'object') return;
  const { local, zone, instant } = value as Partial<ZonedDateTime>;
  if (
    typeof local !== 'string' ||
    typeof zone !== 'string' ||
    typeof instant !== 'string'
  )
    return;
  const resolution = resolveWallTime(local, zone);
  if (!resolution.instants.includes(instant)) return;
  return { local, zone, instant };
}
export function normalizeZonedRange(value: unknown): ZonedRange | undefined {
  if (!value || typeof value !== 'object') return;
  const input = value as Partial<ZonedRange>,
    start = normalizeZoned(input.start),
    end = normalizeZoned(input.end);
  if (!start || !end || Date.parse(end.instant) < Date.parse(start.instant))
    return;
  return { start, end };
}
export type CalendarEvent = { id: string; date: string; title: string };
/** Weekdays use JS convention, Sunday=0; explicit holidays come from the consumer. */
export type DateConstraints = {
  allowedWeekdays?: number[];
  excludedDates?: string[];
  excludedRanges?: { start: string; end: string }[];
};
function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function validStamp(v: unknown): v is string {
  return typeof v === 'string' && !v.startsWith('0000') && !!parseStamp(v);
}
export function decodeDateConstraints(value: unknown): DateConstraints {
  if (!object(value)) throw new Error('Invalid date constraints');
  const result: DateConstraints = {};
  if (value.allowedWeekdays !== undefined) {
    if (
      !Array.isArray(value.allowedWeekdays) ||
      !value.allowedWeekdays.length ||
      value.allowedWeekdays.some((v) => !Number.isInteger(v) || v < 0 || v > 6)
    )
      throw new Error('Invalid weekdays');
    result.allowedWeekdays = [...new Set<number>(value.allowedWeekdays)];
  }
  if (value.excludedDates !== undefined) {
    if (
      !Array.isArray(value.excludedDates) ||
      !value.excludedDates.every(validStamp)
    )
      throw new Error('Invalid excluded dates');
    result.excludedDates = [...new Set<string>(value.excludedDates)];
  }
  if (value.excludedRanges !== undefined) {
    if (
      !Array.isArray(value.excludedRanges) ||
      !value.excludedRanges.every(
        (v) =>
          object(v) &&
          validStamp(v.start) &&
          validStamp(v.end) &&
          v.start <= v.end,
      )
    )
      throw new Error('Invalid excluded range');
    result.excludedRanges = value.excludedRanges.map((v) => ({
      start: v.start,
      end: v.end,
    }));
  }
  return result;
}
export function allowedDate(
  stamp: string,
  constraints?: DateConstraints,
): boolean {
  const date = parseStamp(stamp);
  return (
    !!date &&
    validStamp(stamp) &&
    (!constraints?.allowedWeekdays ||
      constraints.allowedWeekdays.includes(date.getUTCDay())) &&
    !constraints?.excludedDates?.includes(stamp) &&
    !constraints?.excludedRanges?.some(
      (range) => range.start <= stamp && stamp <= range.end,
    )
  );
}
export function allowedDateRange(
  start: string,
  end: string,
  constraints?: DateConstraints,
): boolean {
  if (
    start > end ||
    !allowedDate(start, constraints) ||
    !allowedDate(end, constraints)
  )
    return false;
  if (
    constraints?.excludedDates?.some((date) => start <= date && date <= end) ||
    constraints?.excludedRanges?.some(
      (range) => range.start <= end && range.end >= start,
    )
  )
    return false;
  if (constraints?.allowedWeekdays && constraints.allowedWeekdays.length < 7) {
    const first = parseStamp(start)!,
      last = parseStamp(end)!;
    // At most seven distinct weekdays need checking, regardless of range length.
    for (let i = 0; i < 7 && addDays(first, i) <= last; i++)
      if (!constraints.allowedWeekdays.includes(addDays(first, i).getUTCDay()))
        return false;
  }
  return true;
}
export type Recurrence = {
  start: string;
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
  interval: number;
  weekdays: number[];
  end:
    | { kind: 'never' }
    | { kind: 'count'; count: number }
    | { kind: 'until'; date: string };
  constraints?: DateConstraints;
};
export function normalizeRecurrence(value: unknown): Recurrence | undefined {
  if (
    !object(value) ||
    !validStamp(value.start) ||
    typeof value.frequency !== 'string' ||
    !['daily', 'weekly', 'monthly', 'yearly'].includes(value.frequency) ||
    typeof value.interval !== 'number' ||
    !Number.isSafeInteger(value.interval) ||
    value.interval < 1 ||
    !Array.isArray(value.weekdays) ||
    value.weekdays.some((v) => !Number.isInteger(v) || v < 0 || v > 6) ||
    !object(value.end)
  )
    return;
  const frequency = value.frequency as Recurrence['frequency'];
  const weekdays =
    frequency === 'weekly'
      ? [...new Set<number>(value.weekdays)].sort((a, b) => a - b)
      : [];
  if (frequency === 'weekly' && !weekdays.length) return;
  let end: Recurrence['end'];
  if (value.end.kind === 'never') end = { kind: 'never' };
  else if (
    value.end.kind === 'count' &&
    typeof value.end.count === 'number' &&
    Number.isSafeInteger(value.end.count) &&
    value.end.count > 0
  )
    end = { kind: 'count', count: value.end.count };
  else if (
    value.end.kind === 'until' &&
    validStamp(value.end.date) &&
    value.end.date >= value.start
  )
    end = { kind: 'until', date: value.end.date };
  else return;
  let constraints: DateConstraints | undefined;
  try {
    constraints =
      value.constraints === undefined
        ? undefined
        : decodeDateConstraints(value.constraints);
  } catch {
    return;
  }
  return {
    start: value.start,
    frequency,
    interval: value.interval,
    weekdays,
    end,
    ...(constraints ? { constraints } : {}),
  };
}
/** Calendar recurrence uses Gregorian civil dates, skips impossible month days and
 * counts emitted dates only. Caller controls the preview window and result limit. */
export function occurrences(
  raw: unknown,
  through: string,
  limit: number,
): string[] {
  const rule = normalizeRecurrence(raw);
  if (
    !rule ||
    !validStamp(through) ||
    !Number.isSafeInteger(limit) ||
    limit < 0
  )
    throw new Error('Invalid recurrence or preview window');
  if (!limit || through < rule.start) return [];
  const start = parseStamp(rule.start)!,
    last = parseStamp(
      rule.end.kind === 'until' && rule.end.date < through
        ? rule.end.date
        : through,
    )!;
  const max =
      rule.end.kind === 'count' ? Math.min(limit, rule.end.count) : limit,
    output: string[] = [];
  const emit = (date: Date) => {
    if (date < start || date > last || !Number.isFinite(date.getTime())) return;
    const stamp = dateStamp(date);
    if (allowedDate(stamp, rule.constraints)) output.push(stamp);
  };
  if (rule.frequency === 'daily' || rule.frequency === 'weekly') {
    const weekly = rule.frequency === 'weekly',
      anchor = weekly ? addDays(start, -((start.getUTCDay() + 6) % 7)) : start;
    const step = rule.interval * (weekly ? 7 : 1),
      span = Math.floor((last.getTime() - anchor.getTime()) / DAY);
    const offsets = weekly
      ? rule.weekdays.map((day) => (day + 6) % 7).sort((a, b) => a - b)
      : [0];
    for (let days = 0; days <= span && output.length < max; days += step)
      for (const offset of offsets) {
        if (output.length >= max) break;
        emit(addDays(anchor, days + offset));
      }
  } else {
    const month = start.getUTCFullYear() * 12 + start.getUTCMonth(),
      endMonth = last.getUTCFullYear() * 12 + last.getUTCMonth(),
      step = rule.interval * (rule.frequency === 'yearly' ? 12 : 1);
    for (
      let index = month;
      index <= endMonth && output.length < max;
      index += step
    ) {
      const date = new Date(start);
      date.setUTCDate(1);
      date.setUTCFullYear(
        Math.floor(index / 12),
        index % 12,
        start.getUTCDate(),
      );
      if (date.getUTCMonth() === index % 12) emit(date);
    }
  }
  return output;
}

export type ScheduleFieldKind =
  | 'date'
  | 'date-range'
  | 'multi-date'
  | 'datetime-local'
  | 'zoned-datetime'
  | 'zoned-range'
  | 'recurrence';
export const scheduleFieldKinds: readonly ScheduleFieldKind[] = [
  'date',
  'date-range',
  'multi-date',
  'datetime-local',
  'zoned-datetime',
  'zoned-range',
  'recurrence',
];
export type ScheduleFieldConstraints = {
  minDate?: string;
  maxDate?: string;
  dateConstraints?: DateConstraints;
};
export function normalizeScheduleField(
  kind: ScheduleFieldKind,
  value: unknown,
  field: ScheduleFieldConstraints,
): unknown | undefined {
  const constraints = field.dateConstraints;
  const dateValid = (v: unknown): v is string =>
    validStamp(v) &&
    allowedDate(v, constraints) &&
    (!field.minDate || v >= field.minDate) &&
    (!field.maxDate || v <= field.maxDate);
  if (kind === 'date') return dateValid(value) ? value : undefined;
  if (kind === 'date-range')
    return object(value) &&
      dateValid(value.start) &&
      dateValid(value.end) &&
      allowedDateRange(value.start, value.end, constraints)
      ? { start: value.start, end: value.end }
      : undefined;
  if (kind === 'multi-date')
    return Array.isArray(value) &&
      value.every(dateValid) &&
      new Set(value).size === value.length
      ? value
      : undefined;
  if (kind === 'datetime-local')
    return typeof value === 'string' &&
      validTemporalValue('datetime-local', value) &&
      dateValid(value.slice(0, 10))
      ? value
      : undefined;
  if (kind === 'zoned-datetime') {
    const v = normalizeZoned(value);
    return v && dateValid(v.local.slice(0, 10)) ? v : undefined;
  }
  if (kind === 'zoned-range') {
    const v = normalizeZonedRange(value);
    return v &&
      dateValid(v.start.local.slice(0, 10)) &&
      dateValid(v.end.local.slice(0, 10))
      ? v
      : undefined;
  }
  if (kind === 'recurrence') {
    // A configured policy takes precedence over user-provided constraints.
    const rule = normalizeRecurrence(
      object(value) && constraints ? { ...value, constraints } : value,
    );
    return rule &&
      dateValid(rule.start) &&
      (rule.end.kind !== 'until' ||
        !field.maxDate ||
        rule.end.date <= field.maxDate)
      ? rule
      : undefined;
  }
}
