import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCIDR,
  parseIPRange,
  formatMAC,
  ipNumber,
  formatIP,
  matrixValue,
  vectorValue,
  resizeMatrix,
  transposeMatrix,
  rationalValue,
  normalizeEmail,
  normalizeWebURL,
} from './engineering-model.ts';
import {
  decodeDefinition,
  validateDefinitionValues,
} from './form-definition.ts';
test('CIDR boundaries, IPv6 exact counts, range families and reversed endpoints', () => {
  assert.equal(parseCIDR('۱۹۲.۰.۲.۱۲۹/۲۵')?.canonical, '192.0.2.128/25');
  assert.equal(parseCIDR('192.0.2.129/25')?.last, '192.0.2.255');
  assert.equal(parseCIDR('::/0')?.count, (2n ** 128n).toString());
  assert.equal(parseCIDR('2001:db8::1/128')?.count, '1');
  assert.equal(parseCIDR('::/129'), undefined);
  assert.equal(parseCIDR('1.2.3.4/-1'), undefined);
  assert.equal(parseIPRange({ start: '::1', end: '::ff' })?.count, '255');
  assert.equal(parseIPRange({ start: '::1', end: '1.2.3.4' }), undefined);
  assert.equal(parseIPRange({ start: '10.0.0.2', end: '10.0.0.1' }), undefined);
  assert.equal(
    formatIP(ipNumber('::ffff:192.0.2.1')!.number, 6),
    '::ffff:c000:201',
  );
  assert.throws(() => formatIP(2n ** 32n, 4));
  assert.equal(formatMAC('aa:bb:cc:dd:ee:ff', 'dot', true), 'AABB.CCDD.EEFF');
});
test('numeric matrices preserve dimensions, reject incomplete cells and transpose without losing data', () => {
  assert.deepEqual(
    matrixValue(
      [
        ['۱.۵', 2],
        [3, 4],
      ],
      2,
      2,
    ),
    [
      [1.5, 2],
      [3, 4],
    ],
  );
  assert.equal(matrixValue([[1], [2, 3]]), undefined);
  assert.equal(matrixValue([[1, null]]), undefined);
  assert.equal(vectorValue([1, 'x']), undefined);
  assert.deepEqual(
    transposeMatrix([
      [1, 2, 3],
      [4, 5, 6],
    ]),
    [
      [1, 4],
      [2, 5],
      [3, 6],
    ],
  );
  assert.deepEqual(resizeMatrix([[1, 2]], 2, 3), [
    [1, 2, null],
    [null, null, null],
  ]);
  assert.throws(() => resizeMatrix([], 0, 1));
});
test('exact rational reduction and safe URL and mailbox normalization', () => {
  assert.deepEqual(rationalValue({ numerator: '۱۲', denominator: '-۱۸' }), {
    numerator: '-2',
    denominator: '3',
  });
  assert.deepEqual(
    rationalValue({ numerator: '90071992547409930', denominator: '10' }),
    { numerator: '9007199254740993', denominator: '1' },
  );
  assert.equal(rationalValue({ numerator: '1', denominator: '0' }), undefined);
  assert.equal(normalizeEmail('A+tag@EXAMPLE.COM'), 'A+tag@example.com');
  assert.equal(normalizeEmail('a..b@example.com'), undefined);
  assert.equal(normalizeEmail('a@example.com/path'), undefined);
  assert.equal(normalizeWebURL('https://EXAMPLE.COM'), 'https://example.com/');
  assert.equal(normalizeWebURL('javascript:alert(1)'), undefined);
  assert.equal(normalizeWebURL('https://a:b@example.com'), undefined);
});
test('builder validates and normalizes engineering types at submit, not only in UI', () => {
  const fields = [
    { id: 'a', name: 'cidr', type: 'cidr', label: 'CIDR', required: true },
    {
      id: 'b',
      name: 'matrix',
      type: 'matrix',
      label: 'Matrix',
      matrixRows: 2,
      matrixColumns: 2,
      required: true,
    },
    { id: 'c', name: 'ratio', type: 'ratio', label: 'Ratio', required: true },
    {
      id: 'd',
      name: 'transfer',
      type: 'transfer',
      label: 'Transfer',
      options: [
        { value: 'a', label: 'A' },
        { value: 'b', label: 'B' },
      ],
      max: 1,
    },
  ];
  const def = decodeDefinition({
    version: 1,
    title: 'Engineering',
    steps: [{ id: 's', title: 'Step', fields }],
  });
  const values = {
    cidr: '10.1.2.3/24',
    matrix: [
      [1, '۲'],
      [3, 4],
    ],
    ratio: { numerator: '2', denominator: '4' },
    transfer: ['a'],
  };
  assert.deepEqual(validateDefinitionValues(def, values).data, {
    cidr: '10.1.2.0/24',
    matrix: [
      [1, 2],
      [3, 4],
    ],
    ratio: { numerator: '1', denominator: '2' },
    transfer: ['a'],
  });
  assert.equal(
    validateDefinitionValues(def, {
      ...values,
      matrix: [[1]],
      transfer: ['a', 'b'],
      ratio: { numerator: '2', denominator: '0' },
    }).issues.length,
    3,
  );
});
import { dimensionsValue, convertDimensions } from './engineering-model.ts';
import { transferSelection } from './select-model.ts';
test('dimensions preserve physical length and refuse unknown units or invalid axes', () => {
  assert.deepEqual(
    convertDimensions({ width: 25, height: 15, depth: 10, unit: 'cm' }, 'mm'),
    { width: 250, height: 150, depth: 100, unit: 'mm' },
  );
  assert.equal(
    convertDimensions({ width: 'x', height: 15, unit: 'cm' }, 'mm'),
    undefined,
  );
  assert.equal(
    dimensionsValue({ width: 25, height: 0, unit: 'cm' }),
    undefined,
  );
  assert.equal(
    dimensionsValue({ width: 25, height: 15, unit: '__proto__' }),
    undefined,
  );
  assert.equal(
    dimensionsValue({ width: 25, height: 15, unit: 'cm' }, true),
    undefined,
  );
});
test('transfer preserves selection order, capacity and disabled values', () => {
  const options = [
    { value: 'a', label: 'A' },
    { value: 'b', label: 'B' },
    { value: 'c', label: 'C', disabled: true },
  ];
  assert.deepEqual(
    transferSelection(['a'], options, ['c', 'b', 'b', 'missing'], 'add', 2),
    ['a', 'b'],
  );
  assert.deepEqual(
    transferSelection(['a', 'c'], options, ['a', 'c'], 'remove'),
    ['c'],
  );
  assert.deepEqual(transferSelection(['a'], options, ['b'], 'add', 1), ['a']);
});
test('matrix dimensions in imported form definitions reject impossible or excessive allocation', () => {
  const def = (matrixRows: number) => ({
    version: 1,
    title: 'Test',
    steps: [
      {
        id: 's',
        title: 'Step',
        fields: [
          { id: 'm', name: 'm', label: 'Matrix', type: 'matrix', matrixRows },
        ],
      },
    ],
  });
  for (const bad of [0, 1.5, -1, 1e9])
    assert.throws(() => decodeDefinition(def(bad)));
  assert.equal(decodeDefinition(def(4)).steps[0]!.fields[0]!.matrixRows, 4);
});
