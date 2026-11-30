import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isTypedFilter,
  normalizeFilter,
  replaceFilter,
  validateFilter,
} from './filter-draft.ts';
import { matchesFilter } from './model.ts';

test('draft edits do not mutate the applied query; clearing one preserves the others', () => {
  const initial = [
    { id: 'name', value: { kind: 'text', value: 'a' } },
    { id: 'remote', value: { custom: true } },
  ];
  const draft = replaceFilter(initial, 'name', { kind: 'text', value: 'new' });
  assert.equal(
    initial[0]?.value && (initial[0].value as { value: string }).value,
    'a',
  );
  assert.deepEqual(replaceFilter(draft, 'name'), [initial[1]]);
  assert.deepEqual(
    replaceFilter(initial, 'name', { kind: 'text', value: '  ' }),
    [initial[1]],
  );
});
test('range validation accepts zero, open bounds and Persian digits, rejects invalid and reversed bounds', () => {
  assert.equal(
    validateFilter({ kind: 'number', min: '۰', max: '۱٫۵' }),
    undefined,
  );
  assert.equal(
    validateFilter({ kind: 'number', min: '', max: '0' }),
    undefined,
  );
  assert.equal(
    validateFilter({ kind: 'number', min: '2', max: '1' }),
    'reversed-range',
  );
  assert.equal(
    validateFilter({ kind: 'number', min: '-', max: '' }),
    'invalid-number',
  );
  assert.equal(
    validateFilter({ kind: 'date', min: '2024-02-30', max: '' }),
    'invalid-date',
  );
  assert.equal(
    validateFilter({ kind: 'date', min: '2024-03-01', max: '2024-02-29' }),
    'reversed-range',
  );
  const normalized = normalizeFilter({ kind: 'number', min: '۰', max: '۱٫۵' });
  assert.equal(matchesFilter(1.2, normalized), true);
  assert.equal(matchesFilter(2, normalized), false);
});
test('normalization removes duplicate set values and guards unknown remote filters', () => {
  assert.deepEqual(normalizeFilter({ kind: 'set', values: ['a', 'a', 'b'] }), {
    kind: 'set',
    values: ['a', 'b'],
  });
  assert.equal(isTypedFilter({ kind: 'set', values: [1] }), false);
  assert.equal(isTypedFilter({ kind: 'number', min: '', max: '0' }), true);
});
