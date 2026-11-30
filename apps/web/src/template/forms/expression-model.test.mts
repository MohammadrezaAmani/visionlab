import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  compileExpression,
  evaluateExpression,
  expressionScope,
  formExpressionValue,
  type ExpressionFunction,
} from './expression-model.ts';
import {
  decodeDefinition,
  validateDefinitionValues,
} from './form-definition.ts';
test('expression engine handles precedence, string, boolean, scientific notation and lazy branches', () => {
  assert.equal(evaluateExpression('2 + 3 * 4 ** 2'), 50);
  assert.equal(evaluateExpression('2 ** 3 ** 2'), 512);
  assert.equal(
    evaluateExpression('IF(qty > 10 && active, ROUND(qty * price, 2), 1 / 0)', {
      qty: 12,
      price: 1.234,
      active: true,
    }),
    14.81,
  );
  assert.equal(evaluateExpression('false && (1 / 0 > 0)'), false);
  assert.equal(evaluateExpression('UPPER("hi") + "!"'), 'HI!');
  assert.equal(evaluateExpression('1.25e-3 * 1000'), 1.25);
  assert.deepEqual(compileExpression('x + x + y').references, ['x', 'y']);
});
test('engine rejects unknown symbols, calls, type coercion, unsafe access and resource overflow', () => {
  for (const expr of [
    'a.b',
    'a[0]',
    'constructor()',
    'globalThis',
    '1 +',
    '1 / 0',
    '1 + true',
    'IF(true, 1, missing)',
    'MAX()',
    'ROUND(2, 1.5)',
    '1e999',
    'false && unknown()',
  ])
    assert.throws(() => evaluateExpression(expr), expr);
  assert.throws(() => evaluateExpression('true + 1'));
  assert.throws(() =>
    evaluateExpression('toString', Object.create({ toString: 1 })),
  );
  assert.throws(() =>
    compileExpression('('.repeat(300) + '1' + ')'.repeat(300)),
  );
  const custom: ExpressionFunction = {
    parameters: ['number'],
    returns: 'number',
    run: ([n]) => Number(n) * 2,
  };
  assert.equal(evaluateExpression('DOUBLE(3)', {}, { DOUBLE: custom }), 6);
  assert.throws(() =>
    evaluateExpression('DOUBLE("3")', {}, { DOUBLE: custom }),
  );
  assert.throws(() =>
    evaluateExpression(
      'DOUBLE(3)',
      {},
      { DOUBLE: { ...custom, run: () => Infinity } },
    ),
  );
});
test('form expression is constrained to explicit references and validates at submission', () => {
  const def = decodeDefinition({
    version: 1,
    title: 'Quote',
    steps: [
      {
        id: 's',
        title: 'Quote',
        fields: [
          { id: 'n', name: 'quantity', label: 'Quantity', type: 'number' },
          { id: 'p', name: 'secret', label: 'Secret', type: 'password' },
          {
            id: 'e',
            name: 'expr',
            label: 'Expression',
            type: 'expression',
            expressionVariables: ['quantity'],
          },
        ],
      },
    ],
  });
  assert.equal(
    validateDefinitionValues(def, {
      quantity: 5,
      secret: 'abc',
      expr: 'quantity*3',
    }).issues.length,
    0,
  );
  assert.deepEqual(
    validateDefinitionValues(def, {
      quantity: 5,
      secret: 'abc',
      expr: 'secret',
    }).issues,
    [{ path: ['expr'], code: 'format' }],
  );
  assert.throws(() =>
    decodeDefinition({
      ...def,
      steps: [
        {
          ...def.steps[0],
          fields: def.steps[0]!.fields.map((f) =>
            f.name === 'expr' ? { ...f, expressionVariables: ['secret'] } : f,
          ),
        },
      ],
    }),
  );
  assert.deepEqual(
    Object.keys(
      expressionScope({ quantity: 3, secret: 'hidden' }, ['quantity']),
    ),
    ['quantity'],
  );
  assert.equal(
    formExpressionValue('quantity*4', { quantity: 3 }, ['quantity']),
    12,
  );
});
