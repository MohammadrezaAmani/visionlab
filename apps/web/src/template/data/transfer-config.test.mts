import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyImportPreset,
  decodeImportPresets,
  makeImportPreset,
  flattenRecord,
  recordsAtPointer,
  transformText,
  validateExportColumns,
  decodeExportPresets,
} from './transfer-config.ts';
import { inspectImport } from './import-model.ts';
test('nested JSON pointers do not collide and cannot access inherited values', () => {
  const obj = JSON.parse(
    '{"a/b":{"~x":1},"a.b":2,"a":{"b":3},"items":[1,2],"__proto__":{"x":4}}',
  );
  assert.deepEqual(flattenRecord(obj), {
    '/a~1b/~0x': 1,
    '/a.b': 2,
    '/a/b': 3,
    '/items': [1, 2],
    '/__proto__/x': 4,
  });
  assert.deepEqual(recordsAtPointer({ 'a/b': { '~': [obj] } }, '/a~1b/~0'), [
    obj,
  ]);
  assert.throws(() => recordsAtPointer({}, '/constructor'));
  assert.throws(() => recordsAtPointer({}, '/~2'));
  assert.throws(() => recordsAtPointer({ a: {} }, '/a'));
});
test('transform order is deterministic and the transformed records are validated before commit', () => {
  const rules = {
    n: [
      { kind: 'trim' },
      { kind: 'digits' },
      { kind: 'replace', from: '٬', to: '' },
    ] as const,
  };
  assert.equal(transformText(' ۱٬۲٣ ', rules.n), '123');
  const report = inspectImport(
    [['n'], [' ۱۲ '], ['bad']],
    { n: 0 },
    (row) => (/^\d+$/.test(row.n!) ? undefined : 'number required'),
    { n: [...rules.n] },
  );
  assert.deepEqual(report, {
    rows: [{ n: '12' }],
    issues: [{ row: 3, message: 'number required' }],
  });
});
test('import templates remap by stable header, not source index, and reject ambiguous or deleted columns', () => {
  const p = makeImportPreset(
    'id',
    ' name ',
    'upsert',
    ['Name', 'Count'],
    { name: 0, n: 1 },
    { n: [{ kind: 'trim' }] },
  );
  assert.equal(p.name, 'name');
  assert.deepEqual(decodeImportPresets(JSON.parse(JSON.stringify([p]))), [p]);
  assert.deepEqual(applyImportPreset(p, ['Count', 'Name'], ['name', 'n']), {
    mapping: { name: 1, n: 0 },
    transforms: p.transforms,
    mode: 'upsert',
  });
  assert.throws(() =>
    applyImportPreset(p, ['Name', 'Name', 'Count'], ['name', 'n']),
  );
  assert.throws(() => applyImportPreset(p, ['Name', 'Count'], ['name']));
  assert.throws(() =>
    makeImportPreset('id', 'x', 'append', ['X', 'X'], { n: 0 }, {}),
  );
  assert.throws(() =>
    decodeImportPresets([
      { ...p, transforms: { n: [{ kind: 'replace', from: '', to: 'x' }] } },
    ]),
  );
});
test('export templates preserve order, reject duplicate IDs and reject stale columns on application', () => {
  const p = { id: 'a', name: 'Report', columns: ['b', 'a'] };
  assert.deepEqual(decodeExportPresets([p]), [p]);
  assert.deepEqual(validateExportColumns(p.columns, ['a', 'b']), ['b', 'a']);
  assert.throws(() => validateExportColumns(p.columns, ['a']));
  assert.throws(() => decodeExportPresets([{ ...p, columns: ['b', 'b'] }]));
});
import {
  autoImportMapping,
  appendImportHistory,
  decodeImportHistory,
} from './transfer-config.ts';
test('automatic mapping favors stable ID and does not guess ambiguous headers', () => {
  assert.deepEqual(
    autoImportMapping(
      ['Name', 'id', 'Name', 'amount'],
      [
        { id: 'id', label: 'Name' },
        { id: 'other', label: 'Name' },
        { id: 'amount', label: 'Amount' },
      ],
    ),
    { id: 1, amount: 3 },
  );
  assert.deepEqual(
    autoImportMapping(['id', 'id', 'Name'], [{ id: 'id', label: 'Name' }]),
    {},
  );
  assert.deepEqual(
    autoImportMapping(
      ['Name'],
      [
        { id: 'one', label: 'Name' },
        { id: 'two', label: 'Name' },
      ],
    ),
    {},
  );
  assert.deepEqual(
    autoImportMapping(
      ['one'],
      [
        { id: 'one', label: 'First' },
        { id: 'two', label: 'one' },
      ],
    ),
    { one: 0 },
  );
});
test('history stores outcomes and submitted counts, rejects invalid or duplicated entries', () => {
  const entry = {
    id: 'a',
    at: '2026-11-29T00:00:00Z',
    filename: 'data.csv',
    mode: 'skip',
    submitted: 3,
    status: 'committed',
  } as const;
  const saved = appendImportHistory([], entry);
  assert.deepEqual(decodeImportHistory(JSON.parse(JSON.stringify(saved))), [
    entry,
  ]);
  assert.throws(() => appendImportHistory(saved, entry));
  assert.throws(() => decodeImportHistory([{ ...entry, submitted: -1 }]));
});
test('bad transformation or validator exceptions are row errors and do not produce accepted rows', () => {
  assert.deepEqual(
    inspectImport([['x'], ['a']], { x: 0 }, undefined, {
      x: [{ kind: 'replace', from: '', to: 'b' }],
    }),
    {
      rows: [],
      issues: [
        { row: 2, message: 'Replacement search text must not be empty' },
      ],
    },
  );
  assert.deepEqual(
    inspectImport([['x'], ['a']], { x: 0 }, () => {
      throw new Error('bad row');
    }),
    { rows: [], issues: [{ row: 2, message: 'bad row' }] },
  );
});
