import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDecimal, validateFiles, getPath } from './model.ts';
test('localized numeric input, invalid input and zero', () => {
  assert.equal(parseDecimal('−۱۲٫۵'), -12.5);
  assert.equal(parseDecimal('۰'), 0);
  assert.equal(parseDecimal('1e3'), 1000);
  for (const v of ['', 'Infinity', '1abc', '1,2'])
    assert.equal(parseDecimal(v), undefined);
});
test('file limits and typed accept', () => {
  assert.deepEqual(
    validateFiles([{ name: 'a.png', size: 12, type: 'image/png' }], {
      accept: 'image/*',
      maxBytes: 12,
      maxCount: 1,
    }),
    [],
  );
  assert.deepEqual(
    validateFiles(
      [{ name: 'a.exe', size: 13, type: 'application/octet-stream' }],
      { accept: '.png', maxBytes: 12, maxCount: 0 },
    ),
    ['count', 'a.exe:size', 'a.exe:type'],
  );
});
test('nested field access does not traverse prototype', () => {
  assert.equal(getPath({ a: { b: 0 } }, 'a.b'), 0);
  assert.equal(getPath({}, 'constructor'), undefined);
});
import {
  normalizeIP,
  normalizeMAC,
  validCoordinates,
  durationSeconds,
  parseJSON,
} from './special-model.ts';
test('network address inputs validate and normalize IPv4, compressed IPv6 and MAC addresses', () => {
  assert.equal(normalizeIP('۱۹۲.۰.۲.۱'), '192.0.2.1');
  assert.equal(normalizeIP('2001:0DB8:0:0:0:0:0:1'), '2001:db8::1');
  assert.equal(normalizeIP('::ffff:192.0.2.1'), '::ffff:c000:201');
  assert.equal(normalizeIP('::'), '::');
  for (const ip of [
    '01.2.3.4',
    '256.0.0.1',
    '1::2::3',
    '1:2:3:4:5:6:7',
    '1:2:3:4:5:6:7:8:9',
    '1:2:3:4:5:6:7:8::',
    '[::1]',
    '::ffff:300.0.0.1',
  ])
    assert.equal(normalizeIP(ip), undefined, ip);
  assert.equal(normalizeMAC('0011.2233.4455'), '00:11:22:33:44:55');
  assert.equal(normalizeMAC('00-11-22-33-44-55'), '00:11:22:33:44:55');
  assert.equal(normalizeMAC('00:11-22:33:44:55'), undefined);
});
test('specialized inputs reject invalid coordinates, duration and JSON', () => {
  assert.equal(validCoordinates({ latitude: 90, longitude: -180 }), true);
  assert.equal(validCoordinates({ latitude: 90.01, longitude: 0 }), false);
  assert.equal(validCoordinates({ latitude: null, longitude: 0 }), false);
  assert.equal(durationSeconds('۱٫۵', 'hours'), 5400);
  assert.equal(durationSeconds(-1, 'days'), undefined);
  assert.equal(durationSeconds(Infinity, 'seconds'), undefined);
  assert.deepEqual(parseJSON('{"x":0}'), { ok: true, value: { x: 0 } });
  assert.equal(parseJSON('{"x":}').ok, false);
});
import {
  convertQuantity,
  measurementUnits,
  normalizeMoney,
  formatMask,
} from './quantity-model.ts';
test('unit conversion and money use domain semantics rather than labels', () => {
  const unit = (id: string) => measurementUnits.find((u) => u.id === id)!;
  assert.equal(convertQuantity(32, unit('F'), unit('C')), 0);
  assert.equal(convertQuantity(1, unit('m'), unit('cm')), 100);
  assert.equal(convertQuantity(1, unit('m'), unit('kg')), undefined);
  assert.deepEqual(normalizeMoney({ currency: 'USD', amount: '۰۰۱۲٫۵' }), {
    currency: 'USD',
    amount: '12.50',
  });
  assert.deepEqual(normalizeMoney({ currency: 'USD', amount: '0012.5' }), {
    currency: 'USD',
    amount: '12.50',
  });
  assert.equal(normalizeMoney({ currency: 'JPY', amount: '1.2' }), undefined);
  assert.deepEqual(formatMask('AB1234', 'AA-####'), {
    value: 'AB-1234',
    complete: true,
  });
  assert.equal(formatMask('A11234', 'AA-####').complete, false);
});
import { isJSON, replaceJSON } from './structured-model.ts';
import {
  parseHex,
  toHex,
  toHSV,
  toHSL,
  fromHSV,
  fromHSL,
  validGradient,
  gradientCSS,
} from './color-model.ts';
test('structured editing retains other values, rejects cycles and prototype paths', () => {
  const original = { a: [{ x: 1 }], b: true };
  assert.deepEqual(replaceJSON(original, ['a', '0', 'x'], 2), {
    a: [{ x: 2 }],
    b: true,
  });
  assert.equal(original.a[0]!.x, 1);
  assert.throws(() => replaceJSON(original, ['constructor'], null));
  const cycle: Record<string, unknown> = {};
  cycle.self = cycle;
  assert.equal(isJSON(cycle), false);
  assert.equal(isJSON(new Date()), false);
});
test('color spaces round-trip and gradient generation validates every stop', () => {
  const color = parseHex('#4267a380')!;
  assert.equal(toHex(fromHSV(toHSV(color), color.a)), '#4267a380');
  assert.equal(toHex(fromHSL(toHSL(color), color.a)), '#4267a380');
  const gradient = {
    angle: 90,
    stops: [
      { id: 'b', position: 100, color: '#ffffff' },
      { id: 'a', position: 0, color: '#000000' },
    ],
  };
  assert.equal(
    gradientCSS(gradient),
    'linear-gradient(90deg, #000000 0%, #ffffff 100%)',
  );
  assert.equal(
    validGradient({
      ...gradient,
      stops: [...gradient.stops, { id: 'a', position: 10, color: '#fff' }],
    }),
    false,
  );
});

import {
  decodeDefinition,
  defaultScope,
  validateDefinitionValues,
  setObjectPath,
} from './form-definition.ts';
test('form definition validates nested repeaters and strips inactive dependent values', () => {
  const d = decodeDefinition({
    version: 1,
    title: 'Order',
    steps: [
      {
        id: 's',
        title: 'Order',
        fields: [
          { id: 'f1', name: 'enabled', label: 'Enabled', type: 'switch' },
          {
            id: 'f2',
            name: 'items',
            label: 'Items',
            type: 'repeater',
            min: 1,
            visibleWhen: { field: 'enabled', equals: true },
            children: [
              {
                id: 'f3',
                name: 'quantity',
                label: 'Quantity',
                type: 'integer',
                required: true,
                min: 1,
              },
              {
                id: 'f4',
                name: 'notes',
                label: 'Notes',
                type: 'repeater',
                children: [
                  {
                    id: 'f5',
                    name: 'text',
                    label: 'Text',
                    type: 'text',
                    required: true,
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  });
  const defaults = defaultScope(d.steps[0]!.fields);
  assert.deepEqual(defaults, { enabled: false, items: [] });
  assert.deepEqual(
    validateDefinitionValues(d, { enabled: false, items: [{ quantity: 0 }] }),
    { issues: [], data: { enabled: false } },
  );
  const result = validateDefinitionValues(d, {
    enabled: true,
    items: [{ quantity: 2, notes: [{ text: '' }] }],
  });
  assert.deepEqual(result.issues, [
    { path: ['items', 0, 'notes', 0, 'text'], code: 'required' },
  ]);
  assert.deepEqual(
    validateDefinitionValues(d, {
      enabled: true,
      items: [{ quantity: 2, notes: [{ text: 'ok', extra: 'removed' }] }],
    }).data,
    { enabled: true, items: [{ quantity: 2, notes: [{ text: 'ok' }] }] },
  );
  assert.throws(() =>
    decodeDefinition({
      ...d,
      steps: [
        {
          id: 'x',
          title: 'X',
          fields: [
            {
              id: 'a',
              name: 'a',
              label: 'A',
              type: 'text',
              visibleWhen: { field: 'b', equals: 'x' },
            },
            {
              id: 'b',
              name: 'b',
              label: 'B',
              type: 'text',
              visibleWhen: { field: 'a', equals: 'x' },
            },
          ],
        },
      ],
    }),
  );
  assert.throws(() => setObjectPath({}, '__proto__.bad', 1));
  assert.deepEqual(setObjectPath({ a: { other: 1 } }, 'a.b', 2), {
    a: { other: 1, b: 2 },
  });
});
test('optional fields reject values of an unrelated type', () => {
  const definition = decodeDefinition({
    version: 1,
    title: 'Types',
    steps: [
      {
        id: 's',
        title: 'S',
        fields: [
          { id: 'n', name: 'n', label: 'N', type: 'number' },
          { id: 's1', name: 's', label: 'S', type: 'text' },
          {
            id: 'm',
            name: 'm',
            label: 'M',
            type: 'multi-select',
            options: [{ value: 'x', label: 'X' }],
          },
        ],
      },
    ],
  });
  assert.deepEqual(
    validateDefinitionValues(definition, { n: '', s: [], m: '' }).issues.map(
      (issue) => issue.code,
    ),
    ['type', 'type', 'type'],
  );
  assert.deepEqual(
    validateDefinitionValues(definition, { n: null, s: '', m: [] }).issues,
    [],
  );
});

import { uniqueFiles, sha256File } from './file-queue-model.ts';
test('file queue deduplicates metadata identities, hashes actual file bytes, and handles cancellation', async () => {
  const a = new File(['abc'], 'a.txt', { lastModified: 1 }),
    b = new File(['abc'], 'a.txt', { lastModified: 1 }),
    c = new File(['abcd'], 'a.txt', { lastModified: 1 });
  const { accepted, duplicates } = uniqueFiles([a], [b, c]);
  assert.deepEqual(accepted, [c]);
  assert.deepEqual(duplicates, [b]);
  const progress: (number | null)[] = [];
  assert.equal(
    await sha256File(a, new AbortController().signal, (p) => progress.push(p)),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  );
  assert.ok(progress.includes(1));
  assert.equal(progress.at(-1), 1);
  assert.ok(progress.every((p) => p !== null));
  const abort = new AbortController();
  abort.abort();
  await assert.rejects(() => sha256File(a, abort.signal, () => {}));
});

test('builder compiles specialized value contracts, rejects invalid configuration and structured values', () => {
  const field = (
    name: string,
    type: string,
    extra: Record<string, unknown> = {},
  ) => ({ id: name, name, label: name, type, ...extra });
  const definition = decodeDefinition({
    version: 1,
    title: 'Specialized',
    steps: [
      {
        id: 'step',
        title: 'Step',
        fields: [
          field('ip', 'ip', { required: true }),
          field('color', 'color'),
          field('money', 'money'),
          field('mask', 'masked', { mask: 'AA-##' }),
          field('formula', 'formula'),
          field('range', 'range', { min: 0, max: 100 }),
          field('tree', 'tree-select', {
            treeOptions: [
              {
                id: 'root',
                label: 'Root',
                children: [{ id: 'leaf', label: 'Leaf' }],
              },
            ],
          }),
          field('upload', 'files', { maxBytes: 10 }),
        ],
      },
    ],
  });
  const values = {
    ip: '2001:db8::1',
    color: '#ff0022',
    money: { amount: '12.3', currency: 'USD' },
    mask: 'AB-12',
    formula: '=SUM(A1:B2)',
    range: [5, 20],
    tree: ['leaf'],
    upload: [new File(['abc'], 'a.txt')],
  };
  const output = validateDefinitionValues(definition, values);
  assert.deepEqual(output.issues, []);
  assert.deepEqual(output.data.money, { amount: '12.30', currency: 'USD' });
  assert.deepEqual(
    validateDefinitionValues(definition, {
      ...values,
      ip: 'invalid',
      color: 'red',
      range: [20, 5],
      tree: ['root'],
    }).issues.map((i) => i.path[0]),
    ['ip', 'color', 'range', 'tree'],
  );
  assert.throws(
    () =>
      decodeDefinition({
        version: 1,
        title: 'Test',
        steps: [{ id: 's', title: 'Step', fields: [field('mask', 'masked')] }],
      }),
    /Mask/,
  );
});

import {
  filterOptions,
  optionRows,
  optionWindow,
  nextOption,
  updateSelection,
  mergeOptionPages,
} from './select-model.ts';
test('virtual options render immediately before portal measurement and after search/scroll', () => {
  const rows = optionRows(
    Array.from({ length: 180 }, (_, i) => ({
      value: String(i),
      label: `Currency ${i}`,
    })),
  );
  assert.ok(optionWindow(rows.length, 0, 0, 42).end > 0);
  const slice = optionWindow(rows.length, 4200, 294, 42);
  assert.ok(slice.start <= 100 && slice.end > 100);
  assert.deepEqual(optionWindow(1, 4000, 294, 42), { start: 0, end: 1 });
  assert.deepEqual(optionWindow(0, 0, 0, 42), { start: 0, end: 0 });
});
test('selector search, grouped keyboard navigation and maximum selections', () => {
  const opts = [
    { value: 'ir', label: 'ایران', group: 'Asia' },
    { value: 'x', label: ' disabled', group: 'Asia', disabled: true },
    { value: 'fr', label: 'France', group: 'Europe' },
  ];
  assert.equal(filterOptions(opts, 'ايران', 'fa')[0]?.value, 'ir');
  const rows = optionRows(opts);
  assert.equal(nextOption(rows, -1, 1), 1);
  assert.equal(nextOption(rows, 1, 1), 4);
  assert.deepEqual(updateSelection(['ir'], opts[2]!, true, 1), ['ir']);
  assert.deepEqual(updateSelection(['ir'], opts[0]!, true, 1), []);
  assert.deepEqual(
    mergeOptionPages(opts, [{ value: 'ir', label: 'Iran' }]).map(
      (o) => o.label,
    ),
    ['Iran', ' disabled', 'France'],
  );
});

import {
  decodeRules,
  resolveRules,
  ruleOrder,
  type RuleExpression,
} from './rule-model.ts';
test('form rules derive computed fields, visibility, requiredness and dynamic options, then validate derived data', () => {
  const f = (name: string): RuleExpression => ({ kind: 'field', name }),
    lit = (value: string | number | boolean): RuleExpression => ({
      kind: 'literal',
      value,
    });
  const fields = [
    {
      name: 'total',
      rules: decodeRules({
        computed: {
          kind: 'binary',
          op: 'mul',
          left: f('qty'),
          right: f('price'),
        },
        valid: { kind: 'binary', op: 'gte', left: f('total'), right: lit(0) },
      }),
    },
    { name: 'qty' },
    { name: 'price' },
    {
      name: 'tax',
      rules: decodeRules({
        visible: {
          kind: 'all',
          items: [
            { kind: 'binary', op: 'gt', left: f('total'), right: lit(100) },
            { kind: 'context', name: 'business' },
          ],
        },
        required: lit(true),
      }),
    },
    {
      name: 'method',
      rules: decodeRules({
        optionRules: {
          cash: { kind: 'binary', op: 'lt', left: f('total'), right: lit(100) },
        },
      }),
    },
  ];
  const resolved = resolveRules(
    fields,
    { total: 1, qty: 4, price: 50, tax: 'x', method: 'cash' },
    { business: true },
  );
  assert.equal(resolved.values.total, 200);
  assert.equal(resolved.states.total?.disabled, true);
  assert.equal(resolved.states.tax?.required, true);
  assert.deepEqual(resolved.states.method?.disabledOptions, ['cash']);
  assert.equal(
    resolveRules(fields, { qty: 1, price: 1, tax: 'x' }, { business: true })
      .values.tax,
    undefined,
  );
  assert.throws(() =>
    ruleOrder([
      { name: 'a', rules: { computed: f('b') } },
      { name: 'b', rules: { computed: f('a') } },
    ]),
  );
  assert.throws(() =>
    ruleOrder([{ name: 'a', rules: { computed: f('missing') } }]),
  );
  const bad = resolveRules(
    [
      {
        name: 'x',
        rules: {
          computed: { kind: 'binary', op: 'div', left: lit(1), right: lit(0) },
        },
      },
    ],
    { x: 123 },
  );
  assert.equal(bad.values.x, undefined);
  assert.equal(bad.states.x?.invalid, true);
});
test('compiled definition validation rejects forged computed values, missing conditional required values and disabled options', () => {
  const def = decodeDefinition({
    version: 1,
    title: 'Order',
    steps: [
      {
        id: 's',
        title: 'Order',
        fields: [
          { id: 'q', name: 'qty', label: 'Quantity', type: 'number' },
          {
            id: 'total',
            name: 'total',
            label: 'Total',
            type: 'number',
            rules: {
              computed: {
                kind: 'binary',
                op: 'mul',
                left: { kind: 'field', name: 'qty' },
                right: { kind: 'literal', value: 10 },
              },
            },
          },
          {
            id: 'tax',
            name: 'tax',
            label: 'Tax ID',
            type: 'text',
            rules: {
              required: {
                kind: 'binary',
                op: 'gt',
                left: { kind: 'field', name: 'total' },
                right: { kind: 'literal', value: 100 },
              },
            },
          },
          {
            id: 'p',
            name: 'payment',
            label: 'Payment',
            type: 'select',
            options: [
              { value: 'cash', label: 'Cash' },
              { value: 'card', label: 'Card' },
            ],
            rules: {
              optionRules: {
                cash: {
                  kind: 'binary',
                  op: 'lte',
                  left: { kind: 'field', name: 'total' },
                  right: { kind: 'literal', value: 100 },
                },
              },
            },
          },
        ],
      },
    ],
  });
  const bad = validateDefinitionValues(def, {
    qty: 11,
    total: 0,
    tax: '',
    payment: 'cash',
  });
  assert.deepEqual(bad.issues, [
    { path: ['tax'], code: 'required' },
    { path: ['payment'], code: 'option' },
  ]);
  assert.equal(bad.data.total, 110);
  assert.equal(
    validateDefinitionValues(def, { qty: 11, tax: 'ok', payment: 'card' })
      .issues.length,
    0,
  );
});

import { createHash, randomBytes } from 'node:crypto';
import { StreamingSHA256 } from './sha256-stream.ts';
import { detectFileType } from './file-queue-model.ts';
import { FileScheduler } from './file-scheduler.ts';
test('incremental SHA-256 matches Node crypto at padding and chunk boundaries', () => {
  for (const size of [
    0,
    1,
    55,
    56,
    57,
    63,
    64,
    65,
    119,
    120,
    127,
    128,
    129,
    65537,
    1024 * 1024,
  ]) {
    const bytes = randomBytes(size),
      expected = createHash('sha256').update(bytes).digest('hex');
    for (const chunk of [1, 17, 64, 101, 65536]) {
      const hash = new StreamingSHA256();
      for (let i = 0; i < size; i += chunk)
        hash.update(bytes.subarray(i, i + chunk));
      assert.equal(hash.digest(), expected, `${size}/${chunk}`);
    }
  }
});
test('file signature detection does not trust reported MIME', async () => {
  assert.equal(
    (await detectFileType(new Blob(['%PDF-1.7'], { type: 'image/png' })))?.mime,
    'application/pdf',
  );
  assert.equal(
    await detectFileType(new Blob(['not an image'], { type: 'image/png' })),
    undefined,
  );
});
test('queue honors concurrency, priority, per-job cancellation, retry and cooperative pause', async () => {
  const events: string[] = [];
  let active = 0,
    max = 0;
  const releases = new Map<string, () => void>();
  const scheduler = new FileScheduler<string>(
    async (file, signal, progress, context) => {
      active++;
      max = Math.max(active, max);
      events.push(file);
      try {
        await new Promise<void>((resolve) => {
          releases.set(file, resolve);
        });
        await context.checkpoint();
        signal.throwIfAborted();
        progress(1);
        return file;
      } finally {
        active--;
      }
    },
    2,
  );
  const [a, b, c, d] = scheduler.add(['a', 'b', 'c', 'd']);
  scheduler.priority(d!, 10);
  scheduler.start();
  assert.deepEqual(events, ['d', 'a']);
  assert.equal(max, 2);
  scheduler.pause();
  releases.get('a')!();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(
    scheduler.getSnapshot().find((j) => j.id === a)?.status,
    'paused',
  );
  scheduler.cancel(a!);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(
    scheduler.getSnapshot().find((j) => j.id === a)?.status,
    'cancelled',
  );
  scheduler.resume();
  assert.deepEqual(events, ['d', 'a', 'b']);
  releases.get('d')!();
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(events, ['d', 'a', 'b', 'c']);
  releases.get('b')!();
  releases.get('c')!();
  await new Promise((r) => setTimeout(r, 0));
  scheduler.retry(a!);
  releases.get('a')!();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(scheduler.getSnapshot().find((j) => j.id === a)?.attempts, 2);
  assert.equal(scheduler.getSnapshot().find((j) => j.id === a)?.status, 'done');
  assert.equal(max, 2);
  assert.ok(b && c);
  scheduler.dispose();
});

import {
  generatePassword,
  passwordChecks,
  normalizeOtp,
} from './password-model.ts';
test('password generation respects explicit policy and OTP normalizes local digits and pasted separators', () => {
  const policy = {
    minLength: 12,
    maxLength: 24,
    requireLower: true,
    requireUpper: true,
    requireDigit: true,
    requireSymbol: true,
  };
  for (let i = 0; i < 10; i++) {
    const value = generatePassword(20, policy);
    assert.equal(value.length, 20);
    assert.ok(Object.values(passwordChecks(value, policy)).every(Boolean));
  }
  assert.throws(() => generatePassword(5, policy));
  assert.equal(normalizeOtp('۱۲-٣ ۴x۵۶۷', 6), '123456');
  assert.throws(() => normalizeOtp('1', 0));
});

import { decodePasswordPolicy } from './password-model.ts';
test('serialized password policy is validated and enforced by form definitions', () => {
  assert.throws(() => decodePasswordPolicy({ minLength: 15, maxLength: 10 }));
  assert.throws(() => decodePasswordPolicy({ requireDigit: 'yes' }));
  assert.throws(() =>
    generatePassword(12, { minLength: 12 }, (bytes) => bytes.fill(255)),
  );
  const definition = decodeDefinition({
    version: 1,
    title: 'Password form',
    steps: [
      {
        id: 'step',
        title: 'Step',
        fields: [
          {
            id: 'pw',
            name: 'password',
            label: 'Password',
            type: 'password',
            required: true,
            passwordPolicy: { minLength: 8, requireDigit: true },
          },
        ],
      },
    ],
  });
  assert.equal(
    validateDefinitionValues(definition, { password: 'abcdefgh' }).issues
      .length,
    1,
  );
  assert.equal(
    validateDefinitionValues(definition, { password: 'abcdefg1' }).issues
      .length,
    0,
  );
});

import {
  toCMYK,
  fromCMYK,
  toOKLab,
  fromOKLab,
  toOKLCH,
  fromOKLCH,
  contrastRatio,
  decodePalette,
  rememberColor,
  colorHarmony,
} from './color-model.ts';
test('extended color spaces round trip, report gamut clipping and compute composited WCAG contrast', () => {
  for (const hex of [
    '#000000',
    '#ffffff',
    '#ff0000',
    '#4267a380',
    '#00ff00',
    '#0000ff',
  ]) {
    const c = parseHex(hex)!;
    assert.equal(toHex(fromCMYK(toCMYK(c), c.a)), hex);
    assert.equal(toHex(fromOKLab(toOKLab(c), c.a).color), hex);
    assert.equal(toHex(fromOKLCH(toOKLCH(c), c.a).color), hex);
  }
  assert.equal(fromOKLCH({ l: 0.7, c: 0.5, h: 20 }).clipped, true);
  assert.equal(contrastRatio(parseHex('#000')!, parseHex('#fff')!), 21);
  assert.equal(contrastRatio(parseHex('#fff')!, parseHex('#fff')!), 1);
  assert.equal(
    contrastRatio(parseHex('#000')!, parseHex('#ffffff80')!),
    undefined,
  );
  assert.ok(contrastRatio(parseHex('#00000080')!, parseHex('#fff')!)! < 5);
  assert.deepEqual(colorHarmony(parseHex('#ff0000')!, 'complementary'), [
    '#ff0000',
    '#00ffff',
  ]);
  const p = decodePalette({
    recent: ['#fff', '#ffffff', 'invalid'],
    saved: ['#abc'],
  });
  assert.deepEqual(p, { recent: ['#ffffff'], saved: ['#aabbcc'] });
  assert.deepEqual(rememberColor(p, '#123').recent, ['#112233', '#ffffff']);
  const g = {
    angle: 45,
    stops: [
      { id: 'a', color: '#000', position: 0 },
      { id: 'b', color: '#fff', position: 100 },
    ],
  };
  assert.equal(
    gradientCSS({ ...g, kind: 'radial' }),
    'radial-gradient(circle, #000 0%, #fff 100%)',
  );
  assert.equal(
    gradientCSS({ ...g, kind: 'conic' }),
    'conic-gradient(from 45deg, #000 0%, #fff 100%)',
  );
  assert.equal(validGradient({ ...g, kind: 'bad' }), false);
});

// Keep this suite reachable from the existing template:test command.
