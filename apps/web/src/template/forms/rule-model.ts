export type RuleScalar = string | number | boolean | null;
export type RuleExpression =
  | { kind: 'literal'; value: RuleScalar }
  | { kind: 'field'; name: string }
  | { kind: 'context'; name: string }
  | { kind: 'not'; value: RuleExpression }
  | { kind: 'all' | 'any'; items: RuleExpression[] }
  | {
      kind: 'binary';
      op: RuleOperator;
      left: RuleExpression;
      right: RuleExpression;
    };
export const ruleOperators = [
  'eq',
  'ne',
  'gt',
  'gte',
  'lt',
  'lte',
  'contains',
  'starts',
  'ends',
  'add',
  'sub',
  'mul',
  'div',
  'mod',
  'concat',
] as const;
export type RuleOperator = (typeof ruleOperators)[number];
export type FormRules = {
  visible?: RuleExpression;
  required?: RuleExpression;
  disabled?: RuleExpression;
  computed?: RuleExpression;
  valid?: RuleExpression;
  min?: RuleExpression;
  max?: RuleExpression;
  optionRules?: Record<string, RuleExpression>;
};
const safe = (v: unknown): v is string =>
  typeof v === 'string' &&
  /^[A-Za-z_][A-Za-z0-9_]*$/.test(v) &&
  !['__proto__', 'prototype', 'constructor'].includes(v);
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const scalar = (v: unknown): v is RuleScalar =>
  v === null ||
  typeof v === 'boolean' ||
  typeof v === 'string' ||
  (typeof v === 'number' && Number.isFinite(v));
const read = (r: Record<string, unknown>, k: string) =>
  Object.hasOwn(r, k) ? r[k] : undefined;
export function decodeExpression(
  raw: unknown,
  ancestors = new Set<object>(),
): RuleExpression {
  if (!record(raw) || ancestors.has(raw))
    throw new Error('Invalid or cyclic rule expression');
  ancestors.add(raw);
  const child = (v: unknown) => decodeExpression(v, ancestors);
  let result: RuleExpression;
  switch (raw.kind) {
    case 'literal':
      if (!scalar(raw.value)) throw new Error('Invalid literal');
      result = { kind: 'literal', value: raw.value };
      break;
    case 'field':
    case 'context':
      if (!safe(raw.name)) throw new Error('Invalid reference');
      result = { kind: raw.kind, name: raw.name };
      break;
    case 'not':
      result = { kind: 'not', value: child(raw.value) };
      break;
    case 'all':
    case 'any':
      if (!Array.isArray(raw.items) || !raw.items.length)
        throw new Error('Empty condition group');
      result = { kind: raw.kind, items: raw.items.map(child) };
      break;
    case 'binary':
      if (!ruleOperators.includes(raw.op as RuleOperator))
        throw new Error('Unknown rule operator');
      result = {
        kind: 'binary',
        op: raw.op as RuleOperator,
        left: child(raw.left),
        right: child(raw.right),
      };
      break;
    default:
      throw new Error('Unknown rule expression');
  }
  ancestors.delete(raw);
  return result;
}
export function decodeRules(raw: unknown): FormRules {
  if (!record(raw)) throw new Error('Invalid field rules');
  const result: FormRules = {};
  for (const key of [
    'visible',
    'required',
    'disabled',
    'computed',
    'valid',
    'min',
    'max',
  ] as const)
    if (raw[key] !== undefined) result[key] = decodeExpression(raw[key]);
  if (raw.optionRules !== undefined) {
    if (!record(raw.optionRules)) throw new Error('Invalid option rules');
    result.optionRules = Object.fromEntries(
      Object.entries(raw.optionRules).map(([key, value]) => [
        key,
        decodeExpression(value),
      ]),
    );
  }
  return result;
}
export function references(expr: RuleExpression): string[] {
  switch (expr.kind) {
    case 'field':
      return [expr.name];
    case 'literal':
    case 'context':
      return [];
    case 'not':
      return references(expr.value);
    case 'all':
    case 'any':
      return expr.items.flatMap(references);
    case 'binary':
      return [...references(expr.left), ...references(expr.right)];
  }
}
function condition(v: unknown): boolean {
  if (typeof v !== 'boolean')
    throw new Error('Condition must return a boolean');
  return v;
}
export function evaluateRule(
  expr: RuleExpression,
  values: Record<string, unknown>,
  context: Record<string, unknown> = {},
): RuleScalar {
  const run = (e: RuleExpression) => evaluateRule(e, values, context);
  switch (expr.kind) {
    case 'literal':
      return expr.value;
    case 'field':
    case 'context': {
      const v = read(expr.kind === 'field' ? values : context, expr.name);
      if (v === undefined) return null;
      if (!scalar(v)) throw new Error(`Reference is not scalar: ${expr.name}`);
      return v;
    }
    case 'not':
      return !condition(run(expr.value));
    case 'all':
      return expr.items.every((e) => condition(run(e)));
    case 'any':
      return expr.items.some((e) => condition(run(e)));
    case 'binary': {
      const l = run(expr.left),
        r = run(expr.right),
        op = expr.op;
      if (op === 'eq') return l === r;
      if (op === 'ne') return l !== r;
      if (op === 'concat') return String(l ?? '') + String(r ?? '');
      if (op === 'contains' || op === 'starts' || op === 'ends') {
        if (typeof l !== 'string' || typeof r !== 'string') return false;
        return op === 'contains'
          ? l.includes(r)
          : op === 'starts'
            ? l.startsWith(r)
            : l.endsWith(r);
      }
      if (op === 'gt' || op === 'gte' || op === 'lt' || op === 'lte') {
        if (typeof l === 'number' && typeof r === 'number')
          return op === 'gt'
            ? l > r
            : op === 'gte'
              ? l >= r
              : op === 'lt'
                ? l < r
                : l <= r;
        if (typeof l === 'string' && typeof r === 'string')
          return op === 'gt'
            ? l > r
            : op === 'gte'
              ? l >= r
              : op === 'lt'
                ? l < r
                : l <= r;
        return false;
      }
      if (typeof l !== 'number' || typeof r !== 'number')
        throw new Error('Arithmetic requires finite numbers');
      const n =
        op === 'add'
          ? l + r
          : op === 'sub'
            ? l - r
            : op === 'mul'
              ? l * r
              : op === 'div'
                ? l / r
                : l % r;
      if (!Number.isFinite(n)) throw new Error('Non-finite calculation');
      return n;
    }
  }
}
export type RuleField = {
  name: string;
  rules?: FormRules;
  visibleWhen?: { field: string; equals: RuleScalar };
};
function allExpressions(f: RuleField) {
  return f.rules
    ? [
        ...Object.entries(f.rules)
          .filter(([k]) => k !== 'optionRules')
          .map(([, v]) => v as RuleExpression),
        ...Object.values(f.rules.optionRules ?? {}),
      ]
    : [];
}
/** Check all cross-field references. Self-reference is valid for field validation,
 * but not for visibility, computed values, constraints or options. */
export function ruleOrder<T extends RuleField>(fields: readonly T[]): T[] {
  const map = new Map(fields.map((f) => [f.name, f]));
  if (map.size !== fields.length) throw new Error('Duplicate field');
  const visited = new Set<string>(),
    visiting = new Set<string>(),
    ordered: T[] = [];
  function visit(f: T) {
    if (visited.has(f.name)) return;
    if (visiting.has(f.name))
      throw new Error(`Cyclic rule dependency: ${f.name}`);
    visiting.add(f.name);
    for (const expr of allExpressions(f))
      for (const ref of references(expr))
        if (!map.has(ref)) throw new Error(`Unknown field reference: ${ref}`);
    const deps = [
      ...(f.visibleWhen ? [f.visibleWhen.field] : []),
      ...Object.entries(f.rules ?? {})
        .filter(([k]) => k !== 'valid' && k !== 'optionRules')
        .flatMap(([, e]) => references(e as RuleExpression)),
      ...Object.values(f.rules?.optionRules ?? {}).flatMap(references),
    ];
    for (const dep of deps) {
      const target = map.get(dep);
      if (!target) throw new Error(`Unknown field reference: ${dep}`);
      visit(target);
    }
    visiting.delete(f.name);
    visited.add(f.name);
    ordered.push(f);
  }
  for (const field of fields) visit(field);
  return ordered;
}
export type RuleState = {
  visible: boolean;
  required?: boolean;
  disabled: boolean;
  computed: boolean;
  min?: number;
  max?: number;
  invalid: boolean;
  error?: string;
  disabledOptions: string[];
};
export function resolveRules(
  fields: readonly RuleField[],
  raw: Record<string, unknown>,
  context: Record<string, unknown> = {},
): { values: Record<string, unknown>; states: Record<string, RuleState> } {
  const values = { ...raw },
    states: Record<string, RuleState> = Object.create(null);
  for (const field of ruleOrder(fields)) {
    const rules = field.rules,
      state: RuleState = {
        visible: true,
        disabled: false,
        computed: false,
        invalid: false,
        disabledOptions: [],
      };
    states[field.name] = state;
    const run = (expr: RuleExpression) => evaluateRule(expr, values, context);
    try {
      if (field.visibleWhen)
        state.visible =
          states[field.visibleWhen.field]?.visible !== false &&
          read(values, field.visibleWhen.field) === field.visibleWhen.equals;
      if (rules?.visible)
        state.visible = state.visible && condition(run(rules.visible));
      if (!state.visible) {
        delete values[field.name];
        continue;
      }
      if (rules?.computed) {
        state.computed = true;
        state.disabled = true;
        values[field.name] = run(rules.computed);
      }
      if (rules?.required) state.required = condition(run(rules.required));
      if (rules?.disabled)
        state.disabled = state.disabled || condition(run(rules.disabled));
      for (const bound of ['min', 'max'] as const) {
        if (rules?.[bound]) {
          const n = run(rules[bound]);
          if (typeof n !== 'number')
            throw new Error('Constraint must be numeric');
          state[bound] = n;
        }
      }
      if (
        state.min !== undefined &&
        state.max !== undefined &&
        state.min > state.max
      )
        throw new Error('Reversed dynamic bounds');
      for (const [option, expr] of Object.entries(rules?.optionRules ?? {}))
        if (!condition(run(expr))) state.disabledOptions.push(option);
    } catch (e) {
      state.invalid = true;
      state.error = e instanceof Error ? e.message : String(e);
      if (rules?.computed) delete values[field.name];
    }
  }
  // Validation can compare any field including a later computed value. It cannot
  // change the dependency graph or produce new data.
  for (const field of fields) {
    const state = states[field.name]!;
    if (!state.visible || !field.rules?.valid) continue;
    try {
      state.invalid =
        state.invalid ||
        !condition(evaluateRule(field.rules.valid, values, context));
    } catch (e) {
      state.invalid = true;
      state.error = e instanceof Error ? e.message : String(e);
    }
  }
  return { values, states };
}
