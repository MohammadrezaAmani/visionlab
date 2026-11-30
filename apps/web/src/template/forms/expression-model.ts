export type ExpressionValue = number | string | boolean | null;
export type ExpressionType =
  'number' | 'string' | 'boolean' | 'null' | 'scalar';
export type ExpressionFunction = {
  parameters: readonly ExpressionType[];
  returns: ExpressionType;
  run: (args: readonly ExpressionValue[]) => ExpressionValue;
};
type Token = {
  kind: 'number' | 'string' | 'name' | 'symbol' | 'end';
  text: string;
  at: number;
};
type Node =
  | { kind: 'literal'; value: ExpressionValue }
  | { kind: 'name'; name: string }
  | { kind: 'unary'; op: string; value: Node }
  | { kind: 'binary'; op: string; left: Node; right: Node }
  | { kind: 'call'; name: string; args: Node[] };
const reserved = new Set([
  'constructor',
  'prototype',
  '__proto__',
  'true',
  'false',
  'null',
]);
export const validExpressionName = (name: string) =>
  /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && !reserved.has(name);
const scalar = (v: unknown): v is ExpressionValue =>
  v === null ||
  typeof v === 'string' ||
  typeof v === 'boolean' ||
  (typeof v === 'number' && Number.isFinite(v));
const num = (v: ExpressionValue): number => {
  if (typeof v !== 'number' || !Number.isFinite(v))
    throw new Error('Expected a finite number');
  return v;
};
const bool = (v: ExpressionValue): boolean => {
  if (typeof v !== 'boolean') throw new Error('Expected a boolean');
  return v;
};
const str = (v: ExpressionValue): string => {
  if (typeof v !== 'string') throw new Error('Expected a string');
  return v;
};
const finite = (v: number) => {
  if (!Number.isFinite(v)) throw new Error('Non-finite expression result');
  return v;
};
const precedence: Record<string, number> = {
  '||': 1,
  '&&': 2,
  '==': 3,
  '!=': 3,
  '<': 4,
  '<=': 4,
  '>': 4,
  '>=': 4,
  '+': 5,
  '-': 5,
  '*': 6,
  '/': 6,
  '%': 6,
  '**': 7,
};
function tokenize(source: string, maxTokens: number): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < source.length) {
    if (/\s/u.test(source[i]!)) {
      i++;
      continue;
    }
    const at = i,
      rest = source.slice(i);
    let text: string, kind: Token['kind'];
    const number = rest.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/),
      name = rest.match(/^[A-Za-z_][A-Za-z0-9_]*/);
    if (number) {
      text = number[0];
      kind = 'number';
    } else if (name) {
      text = name[0];
      kind = 'name';
    } else if (source[i] === '"') {
      let j = i + 1;
      for (; j < source.length; j++) {
        if (source[j] === '\\') {
          j++;
          continue;
        }
        if (source[j] === '"') break;
      }
      if (j >= source.length)
        throw new Error(`Unterminated string at ${at + 1}`);
      text = source.slice(i, j + 1);
      kind = 'string';
    } else {
      const match = rest.match(/^(?:\*\*|&&|\|\||==|!=|<=|>=|[+*/%<>()!,-])/);
      if (!match) throw new Error(`Unexpected character at ${at + 1}`);
      text = match[0];
      kind = 'symbol';
    }
    out.push({ kind, text, at });
    i += text.length;
    if (out.length > maxTokens)
      throw new Error('Expression token budget exceeded');
  }
  return [...out, { kind: 'end', text: '', at: source.length }];
}
export function compileExpression(
  source: string,
  limits: { maxTokens?: number; maxDepth?: number; maxLength?: number } = {},
) {
  if (source.length > (limits.maxLength ?? 32768))
    throw new Error('Expression source budget exceeded');
  const tokens = tokenize(source, limits.maxTokens ?? 4096);
  let cursor = 0;
  const refs = new Set<string>();
  const maxDepth = limits.maxDepth ?? 128;
  const peek = () => tokens[cursor]!,
    take = () => tokens[cursor++]!;
  const need = (value: string) => {
    if (peek().text !== value)
      throw new Error(`Expected ${value} at ${peek().at + 1}`);
    take();
  };
  function primary(depth: number): Node {
    if (depth > maxDepth) throw new Error('Expression nesting budget exceeded');
    const token = take();
    if (token.kind === 'number')
      return { kind: 'literal', value: finite(Number(token.text)) };
    if (token.kind === 'string') {
      const value: unknown = JSON.parse(token.text);
      if (typeof value !== 'string') throw new Error('Invalid string');
      return { kind: 'literal', value };
    }
    if (token.kind === 'name') {
      if (
        token.text === 'true' ||
        token.text === 'false' ||
        token.text === 'null'
      )
        return {
          kind: 'literal',
          value: token.text === 'null' ? null : token.text === 'true',
        };
      if (!validExpressionName(token.text))
        throw new Error('Reserved expression name');
      if (peek().text === '(') {
        take();
        const args: Node[] = [];
        if (peek().text !== ')') {
          do {
            args.push(expression(1, depth + 1));
            if (peek().text !== ',') break;
            take();
          } while (true);
        }
        need(')');
        return { kind: 'call', name: token.text, args };
      }
      refs.add(token.text);
      return { kind: 'name', name: token.text };
    }
    if (token.text === '(') {
      const result = expression(1, depth + 1);
      need(')');
      return result;
    }
    if (['!', '+', '-'].includes(token.text))
      return { kind: 'unary', op: token.text, value: expression(7, depth + 1) };
    throw new Error(`Expected an expression at ${token.at + 1}`);
  }
  function expression(min: number, depth: number): Node {
    let left = primary(depth);
    while (
      Object.hasOwn(precedence, peek().text) &&
      precedence[peek().text]! >= min
    ) {
      const op = take().text,
        rank = precedence[op]!;
      left = {
        kind: 'binary',
        op,
        left,
        right: expression(op === '**' ? rank : rank + 1, depth + 1),
      };
    }
    return left;
  }
  const tree = expression(1, 0);
  if (peek().kind !== 'end')
    throw new Error(`Unexpected token at ${peek().at + 1}`);
  // Bound actual tree depth as well: a long chain of left-associative operators
  // doesn't increase parser recursion depth but does increase evaluation depth.
  const stack: [Node, number][] = [[tree, 1]];
  while (stack.length) {
    const [n, d] = stack.pop()!;
    if (d > maxDepth) throw new Error('Expression nesting budget exceeded');
    if (n.kind === 'binary') stack.push([n.left, d + 1], [n.right, d + 1]);
    else if (n.kind === 'unary') stack.push([n.value, d + 1]);
    else if (n.kind === 'call') for (const a of n.args) stack.push([a, d + 1]);
  }
  return { tree, references: [...refs] };
}
const numberFn = (fn: (v: number) => number): ExpressionFunction => ({
  parameters: ['number'],
  returns: 'number',
  run: ([v]) => finite(fn(num(v!))),
});
const builtin: Record<string, ExpressionFunction> = {
  ABS: numberFn(Math.abs),
  SQRT: numberFn(Math.sqrt),
  FLOOR: numberFn(Math.floor),
  CEIL: numberFn(Math.ceil),
  SIN: numberFn(Math.sin),
  COS: numberFn(Math.cos),
  LOG: numberFn(Math.log),
  EXP: numberFn(Math.exp),
  UPPER: {
    parameters: ['string'],
    returns: 'string',
    run: ([v]) => str(v!).toUpperCase(),
  },
  LOWER: {
    parameters: ['string'],
    returns: 'string',
    run: ([v]) => str(v!).toLowerCase(),
  },
  LEN: {
    parameters: ['string'],
    returns: 'number',
    run: ([v]) => Array.from(str(v!)).length,
  },
  TRIM: {
    parameters: ['string'],
    returns: 'string',
    run: ([v]) => str(v!).trim(),
  },
  CONTAINS: {
    parameters: ['string', 'string'],
    returns: 'boolean',
    run: ([a, b]) => str(a!).includes(str(b!)),
  },
  ROUND: {
    parameters: ['number', 'number'],
    returns: 'number',
    run: ([a, b]) => {
      const places = num(b!);
      if (!Number.isInteger(places) || places < 0 || places > 15)
        throw new Error('Invalid precision (0–15)');
      return Number(num(a!).toFixed(places));
    },
  },
};
export const expressionFunctions = [
  ...Object.keys(builtin),
  'IF',
  'MIN',
  'MAX',
];
const matches = (value: ExpressionValue, type: ExpressionType) =>
  type === 'scalar' || (value === null ? 'null' : typeof value) === type;
function checkedExpression(
  source: string,
  custom: Readonly<Record<string, ExpressionFunction>> = {},
) {
  const { tree, references } = compileExpression(source);
  const functions = new Map(Object.entries(builtin));
  for (const [name, fn] of Object.entries(custom)) {
    if (
      !validExpressionName(name) ||
      functions.has(name) ||
      ['IF', 'MIN', 'MAX'].includes(name)
    )
      throw new Error(`Invalid or duplicate function: ${name}`);
    functions.set(name, fn);
  }
  function check(node: Node): void {
    if (node.kind === 'call') {
      const fn = functions.get(node.name),
        count = node.args.length;
      if (
        node.name === 'IF'
          ? count !== 3
          : node.name === 'MIN' || node.name === 'MAX'
            ? count < 1
            : !fn || fn.parameters.length !== count
      )
        throw new Error(
          `Unknown function or wrong argument count: ${node.name}`,
        );
      node.args.forEach(check);
    } else if (node.kind === 'binary') {
      check(node.left);
      check(node.right);
    } else if (node.kind === 'unary') check(node.value);
  }
  check(tree);
  return { tree, references, functions };
}
/** Validate syntax, references, and function names/arity without evaluating data. */
export function validateExpression(
  source: string,
  allowed: readonly string[],
  custom: Readonly<Record<string, ExpressionFunction>> = {},
): string[] {
  const { references } = checkedExpression(source, custom),
    names = new Set(allowed);
  for (const ref of references)
    if (!names.has(ref)) throw new Error(`Unknown variable: ${ref}`);
  return references;
}
export function evaluateExpression(
  source: string,
  variables: Readonly<Record<string, unknown>> = {},
  custom: Readonly<Record<string, ExpressionFunction>> = {},
): ExpressionValue {
  const { tree, references, functions } = checkedExpression(source, custom);
  for (const ref of references)
    if (!Object.hasOwn(variables, ref) || !scalar(variables[ref]))
      throw new Error(`Unknown or non-scalar variable: ${ref}`);
  function run(node: Node): ExpressionValue {
    switch (node.kind) {
      case 'literal':
        return node.value;
      case 'name':
        return variables[node.name] as ExpressionValue;
      case 'unary': {
        const v = run(node.value);
        return node.op === '!' ? !bool(v) : node.op === '-' ? -num(v) : num(v);
      }
      case 'call': {
        if (node.name === 'IF')
          return bool(run(node.args[0]!))
            ? run(node.args[1]!)
            : run(node.args[2]!);
        const args = node.args.map(run);
        if (node.name === 'MIN' || node.name === 'MAX')
          return finite(
            (node.name === 'MIN' ? Math.min : Math.max)(...args.map(num)),
          );
        const fn = functions.get(node.name)!;
        if (args.some((v, i) => !matches(v, fn.parameters[i]!)))
          throw new Error(`Invalid argument type: ${node.name}`);
        const result = fn.run(args);
        if (!scalar(result) || !matches(result, fn.returns))
          throw new Error(`Invalid result type: ${node.name}`);
        return result;
      }
      case 'binary': {
        const l = run(node.left),
          op = node.op;
        if (op === '&&') return bool(l) && bool(run(node.right));
        if (op === '||') return bool(l) || bool(run(node.right));
        const r = run(node.right);
        if (op === '==') return l === r;
        if (op === '!=') return l !== r;
        if (op === '+' && typeof l === 'string' && typeof r === 'string')
          return l + r;
        if (['<', '<=', '>', '>='].includes(op)) {
          const cmp =
            typeof l === 'string' && typeof r === 'string'
              ? l < r
                ? -1
                : l > r
                  ? 1
                  : 0
              : num(l) - num(r);
          return op === '<'
            ? cmp < 0
            : op === '<='
              ? cmp <= 0
              : op === '>'
                ? cmp > 0
                : cmp >= 0;
        }
        const a = num(l),
          b = num(r);
        return finite(
          op === '+'
            ? a + b
            : op === '-'
              ? a - b
              : op === '*'
                ? a * b
                : op === '/'
                  ? a / b
                  : op === '%'
                    ? a % b
                    : a ** b,
        );
      }
    }
  }
  return run(tree);
}
export function expressionScope(
  values: Readonly<Record<string, unknown>>,
  allowed: readonly string[],
): Record<string, ExpressionValue> {
  const result: Record<string, ExpressionValue> = Object.create(null);
  for (const name of allowed)
    if (
      validExpressionName(name) &&
      Object.hasOwn(values, name) &&
      scalar(values[name])
    )
      result[name] = values[name];
  return result;
}
export function formExpressionValue(
  value: string,
  scope: Readonly<Record<string, unknown>>,
  allowed: readonly string[] = [],
  functions: Readonly<Record<string, ExpressionFunction>> = {},
) {
  return evaluateExpression(value, expressionScope(scope, allowed), functions);
}
