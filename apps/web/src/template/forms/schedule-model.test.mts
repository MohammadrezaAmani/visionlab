import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveWallTime,
  normalizeZoned,
  normalizeZonedRange,
  decodeDateConstraints,
  allowedDate,
  allowedDateRange,
  normalizeRecurrence,
  occurrences,
} from './schedule-model.ts';
const resolve = (local: string, zone: string) => resolveWallTime(local, zone);
test('zoned time rejects a DST gap and requires an explicit instant during overlap', () => {
  assert.deepEqual(resolve('2024-03-10T02:30', 'America/New_York'), {
    kind: 'gap',
    instants: [],
  });
  const fold = resolve('2024-11-03T01:30', 'America/New_York');
  assert.deepEqual(fold, {
    kind: 'overlap',
    instants: ['2024-11-03T05:30:00.000Z', '2024-11-03T06:30:00.000Z'],
  });
  const wall = { local: '2024-11-03T01:30', zone: 'America/New_York' };
  assert.equal(normalizeZoned({ ...wall, instant: '' }), undefined);
  assert.deepEqual(normalizeZoned({ ...wall, instant: fold.instants[1] }), {
    ...wall,
    instant: fold.instants[1],
  });
  assert.equal(
    normalizeZoned({ ...wall, instant: '2024-11-03T07:30:00.000Z' }),
    undefined,
  );
  assert.equal(resolve('2024-02-30T00:00', 'UTC').kind, 'invalid');
  assert.equal(resolve('2024-02-29T00:00', 'No/Zone').kind, 'invalid');
});
test('non-hour offsets, half-hour folds and skipped civil day', () => {
  assert.deepEqual(resolve('2024-01-01T12:00', 'Asia/Kathmandu').instants, [
    '2024-01-01T06:15:00.000Z',
  ]);
  assert.deepEqual(
    resolve('2024-04-07T01:45', 'Australia/Lord_Howe').instants,
    ['2024-04-06T14:45:00.000Z', '2024-04-06T15:15:00.000Z'],
  );
  assert.equal(resolve('2011-12-30T12:00', 'Pacific/Apia').kind, 'gap');
  assert.deepEqual(resolve('2024-01-01T12:00', 'Asia/Tehran').instants, [
    '2024-01-01T08:30:00.000Z',
  ]);
});
test('date time ranges compare actual UTC instants, not wall times', () => {
  const start = {
    local: '2024-01-01T12:00',
    zone: 'Asia/Tehran',
    instant: '2024-01-01T08:30:00.000Z',
  };
  const end = {
    local: '2024-01-01T09:00',
    zone: 'UTC',
    instant: '2024-01-01T09:00:00.000Z',
  };
  assert.deepEqual(normalizeZonedRange({ start, end }), { start, end });
  assert.equal(normalizeZonedRange({ start: end, end: start }), undefined);
});
test('date constraints reject a range crossing a holiday, blocked interval or weekday', () => {
  const c = decodeDateConstraints({
    allowedWeekdays: [1, 2, 3, 4, 5],
    excludedDates: ['2024-01-03'],
    excludedRanges: [{ start: '2024-01-08', end: '2024-01-09' }],
  });
  assert.equal(allowedDate('2024-01-03', c), false);
  assert.equal(allowedDate('2024-01-04', c), true);
  assert.equal(allowedDateRange('2024-01-02', '2024-01-04', c), false);
  assert.equal(allowedDateRange('2024-01-04', '2024-01-05', c), true);
  assert.equal(allowedDateRange('2024-01-05', '2024-01-15', c), false);
  assert.throws(() =>
    decodeDateConstraints({
      excludedRanges: [{ start: '2024-02-02', end: '2024-02-01' }],
    }),
  );
  assert.throws(() => decodeDateConstraints({ allowedWeekdays: [] }));
});
test('recurrence monthly skips impossible days, weekly is ordered and count excludes blocked days', () => {
  const base = {
    start: '2024-01-31',
    frequency: 'monthly',
    interval: 1,
    weekdays: [],
    end: { kind: 'count', count: 3 },
  };
  assert.deepEqual(occurrences(base, '2025-12-31', 10), [
    '2024-01-31',
    '2024-03-31',
    '2024-05-31',
  ]);
  const weekly = {
    ...base,
    start: '2024-01-03',
    frequency: 'weekly',
    weekdays: [5, 1, 3],
    interval: 2,
    end: { kind: 'count', count: 4 },
    constraints: { excludedDates: ['2024-01-05'] },
  };
  assert.deepEqual(occurrences(weekly, '2024-03-01', 10), [
    '2024-01-03',
    '2024-01-15',
    '2024-01-17',
    '2024-01-19',
  ]);
  assert.deepEqual(
    occurrences(
      { ...base, start: '2024-02-29', frequency: 'yearly' },
      '2033-01-01',
      10,
    ),
    ['2024-02-29', '2028-02-29', '2032-02-29'],
  );
  assert.equal(normalizeRecurrence({ ...base, interval: 0 }), undefined);
  assert.equal(
    normalizeRecurrence({
      ...base,
      end: { kind: 'until', date: '2024-01-01' },
    }),
    undefined,
  );
});
import {
  decodeDefinition,
  validateDefinitionValues,
} from './form-definition.ts';
test('serialized date constraints apply during form validation and reject forged zones and policies', () => {
  const constraints = {
    allowedWeekdays: [1, 2, 3, 4, 5],
    excludedDates: ['2024-01-03'],
  };
  const def = decodeDefinition({
    version: 1,
    title: 'Schedule',
    steps: [
      {
        id: 's',
        title: 'Schedule',
        fields: [
          {
            id: 'd',
            name: 'dates',
            label: 'Dates',
            type: 'date-range',
            dateConstraints: constraints,
          },
          {
            id: 'z',
            name: 'zoned',
            label: 'Zoned',
            type: 'zoned-datetime',
            required: true,
          },
          {
            id: 'r',
            name: 'repeat',
            label: 'Repeat',
            type: 'recurrence',
            dateConstraints: constraints,
          },
        ],
      },
    ],
  });
  const value = {
    dates: { start: '2024-01-04', end: '2024-01-05' },
    zoned: {
      local: '2024-01-01T12:00',
      zone: 'Asia/Tehran',
      instant: '2024-01-01T08:30:00.000Z',
    },
    repeat: {
      start: '2024-01-02',
      frequency: 'daily',
      interval: 1,
      weekdays: [],
      end: { kind: 'count', count: 2 },
      constraints: { allowedWeekdays: [0] },
    },
  };
  const valid = validateDefinitionValues(def, value);
  assert.deepEqual(valid.issues, []);
  assert.deepEqual(
    (valid.data.repeat as { constraints: unknown }).constraints,
    constraints,
  );
  assert.deepEqual(occurrences(valid.data.repeat, '2024-02-01', 10), [
    '2024-01-02',
    '2024-01-04',
  ]);
  assert.equal(
    validateDefinitionValues(def, {
      ...value,
      dates: { start: '2024-01-02', end: '2024-01-04' },
      zoned: { ...value.zoned, instant: '2024-01-01T09:00:00.000Z' },
    }).issues.length,
    2,
  );
});
