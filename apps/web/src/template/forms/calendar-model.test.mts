import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseStamp,
  monthGrid,
  dateStamp,
  nextMonth,
  previousMonth,
  monthStart,
} from './calendar-model.ts';
test('Gregorian leap dates and week alignment', () => {
  assert.equal(parseStamp('2024-02-30'), undefined);
  const anchor = parseStamp('2024-02-18')!;
  const grid = monthGrid(anchor, 'gregory', 1);
  assert.equal(grid[0]?.stamp, '2024-01-29');
  assert.equal(grid.filter((d) => d.inMonth).length, 29);
  assert.equal(dateStamp(nextMonth(anchor, 'gregory')), '2024-03-01');
});
test('Persian year boundary and calendar navigation', () => {
  const anchor = parseStamp('2024-03-21')!;
  assert.equal(dateStamp(monthStart(anchor, 'persian')), '2024-03-20');
  assert.equal(dateStamp(nextMonth(anchor, 'persian')), '2024-04-20');
  assert.equal(dateStamp(previousMonth(anchor, 'persian')), '2024-02-20');
  assert.equal(
    monthGrid(anchor, 'persian', 6).filter((d) => d.inMonth).length,
    31,
  );
});
import { calendarYear, calendarYearStart } from './calendar-model.ts';
test('direct calendar year navigation uses the selected calendar', () => {
  const anchor = parseStamp('2026-11-28')!;
  assert.equal(
    dateStamp(calendarYearStart(anchor, 'gregory', 1990)),
    '1990-01-01',
  );
  assert.equal(
    dateStamp(calendarYearStart(anchor, 'gregory', 1)),
    '0001-01-01',
  );
  assert.equal(
    dateStamp(calendarYearStart(anchor, 'persian', 1403)),
    '2024-03-20',
  );
  for (const calendar of ['gregory', 'persian', 'islamic-civil'] as const) {
    const year = calendarYear(anchor, calendar) - 45;
    const first = calendarYearStart(anchor, calendar, year);
    assert.equal(calendarYear(first, calendar), year);
    assert.equal(
      calendarYear(new Date(first.getTime() - 86400000), calendar),
      year - 1,
    );
  }
});
import { periodFor, validTimeRange } from './date-period.ts';
test('date periods respect calendar boundaries and overnight option', () => {
  assert.deepEqual(periodFor('2024-02-15', 'month', 'gregory', 1), {
    start: '2024-02-01',
    end: '2024-02-29',
  });
  assert.deepEqual(periodFor('2024-03-20', 'year', 'persian', 6), {
    start: '2024-03-20',
    end: '2025-03-20',
  });
  assert.equal(validTimeRange({ start: '23:00', end: '01:00' }), false);
  assert.equal(validTimeRange({ start: '23:00', end: '01:00' }, true), true);
  assert.equal(validTimeRange({ start: '25:00', end: '01:00' }, true), false);
});
