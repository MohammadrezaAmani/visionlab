export type DisplayCalendar = 'gregory' | 'persian' | 'islamic-civil';
const DAY_MS = 86_400_000;
export function dateStamp(date: Date): string {
  return date.toISOString().slice(0, 10);
}
export function parseStamp(stamp: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(stamp)) return undefined;
  const d = new Date(`${stamp}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && dateStamp(d) === stamp ? d : undefined;
}
export function addDays(date: Date, amount: number): Date {
  return new Date(date.getTime() + amount * DAY_MS);
}
export function calendarDay(date: Date, calendar: DisplayCalendar): number {
  const format = new Intl.DateTimeFormat('en', {
    calendar,
    numberingSystem: 'latn',
    timeZone: 'UTC',
    day: 'numeric',
  });
  return Number(
    format.formatToParts(date).find((p) => p.type === 'day')?.value,
  );
}
export function monthStart(date: Date, calendar: DisplayCalendar): Date {
  return addDays(date, 1 - calendarDay(date, calendar));
}
export function nextMonth(date: Date, calendar: DisplayCalendar): Date {
  const first = monthStart(date, calendar);
  for (let i = 1; i <= 32; i++) {
    const d = addDays(first, i);
    if (calendarDay(d, calendar) === 1) return d;
  }
  throw new Error('Unsupported calendar month');
}
export function previousMonth(date: Date, calendar: DisplayCalendar): Date {
  return monthStart(addDays(monthStart(date, calendar), -1), calendar);
}
export function monthGrid(
  anchor: Date,
  calendar: DisplayCalendar,
  weekStart: number,
): { stamp: string; inMonth: boolean; day: number }[] {
  const first = monthStart(anchor, calendar),
    end = nextMonth(first, calendar);
  const offset = (first.getUTCDay() - weekStart + 7) % 7;
  const cells =
    Math.ceil((offset + (end.getTime() - first.getTime()) / DAY_MS) / 7) * 7;
  return Array.from({ length: cells }, (_, index) => {
    const date = addDays(first, index - offset);
    return {
      stamp: dateStamp(date),
      day: calendarDay(date, calendar),
      inMonth: date >= first && date < end,
    };
  });
}

export function calendarYear(date: Date, calendar: DisplayCalendar): number {
  if (calendar === 'gregory') return date.getUTCFullYear();
  const parts = new Intl.DateTimeFormat('en', {
    calendar,
    numberingSystem: 'latn',
    timeZone: 'UTC',
    year: 'numeric',
  }).formatToParts(date);
  return Number(parts.find((p) => p.type === 'year')?.value);
}
/** Jump directly using an estimate, then correct via actual calendar boundaries.
 * Supported calendars have 12 months and positive years. No Gregorian month assumptions. */
export function calendarYearStart(
  anchor: Date,
  calendar: DisplayCalendar,
  year: number,
): Date {
  if (!Number.isInteger(year) || year < 1)
    throw new RangeError('Invalid calendar year');
  const current = calendarYear(anchor, calendar);
  const estimate = calendar === 'islamic-civil' ? 354.367 : 365.2425;
  let date = monthStart(
    addDays(anchor, Math.round((year - current) * estimate)),
    calendar,
  );
  // The estimate can land on either side of the target. Move by real month boundaries.
  while (calendarYear(date, calendar) > year)
    date = previousMonth(date, calendar);
  while (calendarYear(date, calendar) < year) date = nextMonth(date, calendar);
  while (calendarYear(previousMonth(date, calendar), calendar) === year)
    date = previousMonth(date, calendar);
  return date;
}
