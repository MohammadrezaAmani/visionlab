import {
  addDays,
  dateStamp,
  parseStamp,
  monthStart,
  nextMonth,
  calendarYearStart,
  calendarYear,
  type DisplayCalendar,
} from './calendar-model.ts';
export type DatePeriod = { start: string; end: string };
export function periodFor(
  stamp: string,
  kind: 'week' | 'month' | 'quarter' | 'year',
  calendar: DisplayCalendar,
  weekStart: number,
): DatePeriod | undefined {
  const date = parseStamp(stamp);
  if (!date || !Number.isInteger(weekStart) || weekStart < 0 || weekStart > 6)
    return;
  let start: Date, end: Date;
  if (kind === 'week') {
    start = addDays(date, -((date.getUTCDay() - weekStart + 7) % 7));
    end = addDays(start, 6);
  } else if (kind === 'month') {
    start = monthStart(date, calendar);
    end = addDays(nextMonth(start, calendar), -1);
  } else {
    const year = calendarYear(date, calendar);
    start = calendarYearStart(date, calendar, year);
    if (kind === 'year')
      end = addDays(calendarYearStart(date, calendar, year + 1), -1);
    else {
      let q = start;
      for (let i = 0; i < 4; i++) {
        let next = q;
        for (let j = 0; j < 3; j++) next = nextMonth(next, calendar);
        if (date < next)
          return { start: dateStamp(q), end: dateStamp(addDays(next, -1)) };
        q = next;
      }
      return;
    }
  }
  return { start: dateStamp(start), end: dateStamp(end) };
}
export function validPeriod(value: unknown): value is DatePeriod {
  if (!value || typeof value !== 'object') return false;
  const v = value as DatePeriod;
  return (
    typeof v.start === 'string' &&
    typeof v.end === 'string' &&
    !!parseStamp(v.start) &&
    !!parseStamp(v.end) &&
    v.start <= v.end
  );
}
export function validTimeRange(value: unknown, overnight = false): boolean {
  if (!value || typeof value !== 'object') return false;
  const v = value as { start: string; end: string };
  const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  return (
    typeof v.start === 'string' &&
    typeof v.end === 'string' &&
    time.test(v.start) &&
    time.test(v.end) &&
    (overnight || v.start <= v.end)
  );
}
