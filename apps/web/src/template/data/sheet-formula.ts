/** A deterministic, local spreadsheet evaluator. No JavaScript evaluation or external references. */
export type CellResult = number | string;
const errors = new Set([
  '#REF!',
  '#VALUE!',
  '#DIV/0!',
  '#CYCLE!',
  '#ERROR!',
  '#NUM!',
]);
class FormulaError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}
function fail(code: string): never {
  throw new FormulaError(code);
}
function number(value: CellResult): number {
  if (typeof value === 'number') return value;
  if (errors.has(value)) return fail(value);
  if (!value.trim()) return 0;
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim()))
    return fail('#VALUE!');
  const n = Number(value);
  return Number.isFinite(n) ? n : fail('#NUM!');
}
function finite(value: number): number {
  return Number.isFinite(value) ? value : fail('#NUM!');
}
export function cellAddress(reference: string): [number, number] | undefined {
  const m = /^\$?([A-Z]+)\$?([1-9]\d*)$/i.exec(reference);
  if (!m) return;
  let col = 0;
  for (const c of m[1]!.toUpperCase()) {
    col = col * 26 + c.charCodeAt(0) - 64;
    if (!Number.isSafeInteger(col)) return;
  }
  const row = Number(m[2]);
  if (!Number.isSafeInteger(row)) return;
  return [row - 1, col - 1];
}
type Token = {
  kind: 'number' | 'word' | 'symbol' | 'ref' | 'error' | 'string';
  value: string;
};
const referencePattern = String.raw`(?:(?:'(?:[^']|'')+'|[A-Za-z_][A-Za-z0-9_.]*)!)?\$?[A-Za-z]+\$?[1-9]\d*(?![A-Za-z0-9_.])`;
const referenceStart = new RegExp(`^${referencePattern}`);
const referenceGlobal = () =>
  new RegExp(`(?<![A-Za-z0-9_.])${referencePattern}`, 'g');
// Preserve quoted text in imported Excel formulas even if this evaluator cannot execute it.
function replaceReferences(
  formula: string,
  replace: (raw: string) => string,
): string {
  const pattern = new RegExp(`"(?:[^"]|"")*"|${referenceGlobal().source}`, 'g');
  return formula.replace(pattern, (raw, offset: number) =>
    raw.startsWith('"') || formula[offset + raw.length] === '('
      ? raw
      : replace(raw),
  );
}
function splitReference(raw: string): { sheet?: string; address: string } {
  const bang = raw.lastIndexOf('!');
  if (bang < 0) return { address: raw };
  const prefix = raw.slice(0, bang);
  return {
    sheet: prefix.startsWith("'")
      ? prefix.slice(1, -1).replace(/''/g, "'")
      : prefix,
    address: raw.slice(bang + 1),
  };
}
export function sheetReference(name: string): string {
  return `'${name.replace(/'/g, "''")}'!`;
}
export function rewriteSheetReferences(
  formula: string,
  oldName: string,
  newName?: string,
): string {
  if (!formula.startsWith('=')) return formula;
  return replaceReferences(formula, (raw) => {
    const ref = splitReference(raw);
    return ref.sheet?.toLowerCase() === oldName.toLowerCase()
      ? newName === undefined
        ? '#REF!'
        : sheetReference(newName) + ref.address
      : raw;
  });
}
export function shiftFormula(
  formula: string,
  rowOffset: number,
  columnOffset: number,
): string {
  if (!formula.startsWith('=')) return formula;
  return replaceReferences(formula, (raw) => {
    const ref = splitReference(raw),
      point = cellAddress(ref.address);
    if (!point) return raw;
    const match = /^(\$?)([A-Z]+)(\$?)([1-9]\d*)$/i.exec(ref.address)!;
    const r = point[0] + (match[3] ? 0 : rowOffset),
      c = point[1] + (match[1] ? 0 : columnOffset);
    if (r < 0 || c < 0 || !Number.isSafeInteger(r) || !Number.isSafeInteger(c))
      return '#REF!';
    let col = '';
    for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26))
      col = String.fromCharCode(65 + ((n - 1) % 26)) + col;
    return (
      (ref.sheet === undefined ? '' : raw.slice(0, raw.lastIndexOf('!') + 1)) +
      match[1] +
      col +
      match[3] +
      (r + 1)
    );
  });
}
function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  while (index < text.length) {
    const part = text.slice(index);
    const space = /^\s+/.exec(part);
    if (space) {
      index += space[0].length;
      continue;
    }
    const match = /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i.exec(part);
    if (match) {
      tokens.push({ kind: 'number', value: match[0] });
      index += match[0].length;
      continue;
    }
    const error = [...errors].find((e) => part.startsWith(e));
    if (error) {
      tokens.push({ kind: 'error', value: error });
      index += error.length;
      continue;
    }
    const quoted = /^"(?:[^"]|"")*"/.exec(part);
    if (quoted) {
      tokens.push({
        kind: 'string',
        value: quoted[0].slice(1, -1).replace(/""/g, '"'),
      });
      index += quoted[0].length;
      continue;
    }
    const reference = referenceStart.exec(part);
    if (reference && !/^\s*\(/.test(part.slice(reference[0].length))) {
      tokens.push({ kind: 'ref', value: reference[0] });
      index += reference[0].length;
      continue;
    }
    const word = /^[A-Z][A-Z0-9]*/i.exec(part);
    if (word) {
      tokens.push({ kind: 'word', value: word[0].toUpperCase() });
      index += word[0].length;
      continue;
    }
    const pair = /^(?:<=|>=|<>)/.exec(part);
    if (pair) {
      tokens.push({ kind: 'symbol', value: pair[0] });
      index += 2;
      continue;
    }
    const c = part[0]!;
    if ('+-*/^(),:%&=<>'.includes(c)) {
      tokens.push({ kind: 'symbol', value: c });
      index++;
      continue;
    }
    return fail('#ERROR!');
  }
  return tokens;
}
type Expr = () => CellResult;
type Argument = () => CellResult[];
const checked = (value: CellResult): CellResult =>
  typeof value === 'string' && errors.has(value) ? fail(value) : value;
const text = (value: CellResult) => String(checked(value));
function compare(a: CellResult, b: CellResult): number {
  a = checked(a);
  b = checked(b);
  const numeric = (v: CellResult) =>
    typeof v === 'number' ||
    (!!v.trim() &&
      /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(v.trim()));
  return numeric(a) && numeric(b)
    ? number(a) - number(b)
    : String(a).toLowerCase().localeCompare(String(b).toLowerCase());
}
export const formulaFunctions = [
  'SUM',
  'AVERAGE',
  'MIN',
  'MAX',
  'COUNT',
  'COUNTA',
  'PRODUCT',
  'MEDIAN',
  'ABS',
  'ROUND',
  'ROUNDUP',
  'ROUNDDOWN',
  'INT',
  'MOD',
  'SQRT',
  'POWER',
  'LOG10',
  'EXP',
  'SIN',
  'COS',
  'TAN',
  'IF',
  'IFERROR',
  'AND',
  'OR',
  'NOT',
  'LEN',
  'LOWER',
  'UPPER',
  'TRIM',
  'LEFT',
  'RIGHT',
  'MID',
  'CONCAT',
  'COUNTIF',
  'SUMIF',
] as const;
class Parser {
  private i = 0;
  private tokens: Token[];
  private cell: (address: string) => CellResult;
  private range: (start: string, end: string) => CellResult[];
  constructor(
    tokens: Token[],
    cell: (address: string) => CellResult,
    range: (start: string, end: string) => CellResult[],
  ) {
    this.tokens = tokens;
    this.cell = cell;
    this.range = range;
  }
  private take(value: string) {
    const t = this.tokens[this.i];
    if (t?.kind === 'symbol' && t.value === value) {
      this.i++;
      return true;
    }
    return false;
  }
  private expect(value: string) {
    if (!this.take(value)) fail('#ERROR!');
  }
  compile(): Expr {
    const expr = this.comparison();
    if (this.i !== this.tokens.length) fail('#ERROR!');
    return expr;
  }
  parse(): CellResult {
    const result = checked(this.compile()());
    return typeof result === 'number' ? finite(result) : result;
  }
  private comparison(): Expr {
    let left = this.concat();
    while (true) {
      const t = this.tokens[this.i];
      if (
        t?.kind !== 'symbol' ||
        !['=', '<>', '<', '>', '<=', '>='].includes(t.value)
      )
        return left;
      this.i++;
      const a = left,
        b = this.concat(),
        op = t.value;
      left = () => {
        const n = compare(a(), b());
        return Number(
          op === '='
            ? n === 0
            : op === '<>'
              ? n !== 0
              : op === '<'
                ? n < 0
                : op === '>'
                  ? n > 0
                  : op === '<='
                    ? n <= 0
                    : n >= 0,
        );
      };
    }
  }
  private concat(): Expr {
    let left = this.sum();
    while (this.take('&')) {
      const a = left,
        b = this.sum();
      left = () => text(a()) + text(b());
    }
    return left;
  }
  private sum(): Expr {
    let left = this.product();
    while (true) {
      if (this.take('+')) {
        const a = left,
          b = this.product();
        left = () => finite(number(a()) + number(b()));
      } else if (this.take('-')) {
        const a = left,
          b = this.product();
        left = () => finite(number(a()) - number(b()));
      } else return left;
    }
  }
  private product(): Expr {
    let left = this.unary();
    while (true) {
      if (this.take('*')) {
        const a = left,
          b = this.unary();
        left = () => finite(number(a()) * number(b()));
      } else if (this.take('/')) {
        const a = left,
          b = this.unary();
        left = () => {
          const d = number(b());
          return d === 0 ? fail('#DIV/0!') : finite(number(a()) / d);
        };
      } else return left;
    }
  }
  private unary(): Expr {
    if (this.take('+')) {
      const v = this.unary();
      return () => number(v());
    }
    if (this.take('-')) {
      const v = this.unary();
      return () => -number(v());
    }
    return this.power();
  }
  private power(): Expr {
    let a = this.primary();
    while (this.take('%')) {
      const v = a;
      a = () => number(v()) / 100;
    }
    if (this.take('^')) {
      const b = this.unary();
      return () => finite(number(a()) ** number(b()));
    }
    return a;
  }
  private primary(): Expr {
    if (this.take('(')) {
      const v = this.comparison();
      this.expect(')');
      return v;
    }
    const t = this.tokens[this.i++];
    if (!t) return fail('#ERROR!');
    if (t.kind === 'number') return () => finite(Number(t.value));
    if (t.kind === 'string') return () => t.value;
    if (t.kind === 'error') return () => fail(t.value);
    if (t.kind === 'ref') return () => checked(this.cell(t.value));
    if (t.kind === 'word') {
      if (t.value === 'TRUE' || t.value === 'FALSE')
        return () => Number(t.value === 'TRUE');
      if (this.take('(')) return this.call(t.value);
    }
    return fail('#ERROR!');
  }
  private call(name: string): Expr {
    if (!(formulaFunctions as readonly string[]).includes(name))
      return fail('#ERROR!');
    const args: Argument[] = [];
    if (!this.take(')')) {
      do {
        const token = this.tokens[this.i];
        if (token?.kind === 'ref' && this.tokens[this.i + 1]?.value === ':') {
          this.i += 2;
          const end = this.tokens[this.i++];
          if (!end || end.kind !== 'ref') return fail('#REF!');
          args.push(() => this.range(token.value, end.value));
        } else {
          const expr = this.comparison();
          args.push(() => [expr()]);
        }
      } while (this.take(','));
      this.expect(')');
    }
    return () => {
      const arg = (i: number) => {
        if (!args[i]) return fail('#VALUE!');
        const values = args[i]!();
        if (values.length !== 1) return fail('#VALUE!');
        return checked(values[0]!);
      };
      const n = (i: number) => number(arg(i)),
        s = (i: number) => text(arg(i)),
        arity = (min: number, max = min) => {
          if (args.length < min || args.length > max) fail('#VALUE!');
        };
      if (name === 'IF') {
        arity(2, 3);
        return n(0) !== 0 ? arg(1) : args.length === 3 ? arg(2) : 0;
      }
      if (name === 'IFERROR') {
        arity(2);
        try {
          return arg(0);
        } catch (e) {
          if (!(e instanceof FormulaError)) throw e;
          return arg(1);
        }
      }
      if (name === 'NOT') {
        arity(1);
        return Number(!n(0));
      }
      if (
        name === 'LEN' ||
        name === 'LOWER' ||
        name === 'UPPER' ||
        name === 'TRIM'
      ) {
        arity(1);
        const v = s(0);
        return name === 'LEN'
          ? v.length
          : name === 'LOWER'
            ? v.toLowerCase()
            : name === 'UPPER'
              ? v.toUpperCase()
              : v.trim().replace(/ +/g, ' ');
      }
      if (name === 'LEFT' || name === 'RIGHT' || name === 'MID') {
        arity(name === 'MID' ? 3 : 1, name === 'MID' ? 3 : 2);
        const v = s(0),
          count = Math.trunc(args.length === 1 ? 1 : n(name === 'MID' ? 2 : 1));
        if (count < 0) return fail('#VALUE!');
        if (name === 'MID') {
          const start = Math.trunc(n(1));
          return start < 1
            ? fail('#VALUE!')
            : v.slice(start - 1, start - 1 + count);
        }
        return name === 'LEFT'
          ? v.slice(0, count)
          : count
            ? v.slice(-count)
            : '';
      }
      if (
        ['ABS', 'INT', 'SQRT', 'LOG10', 'EXP', 'SIN', 'COS', 'TAN'].includes(
          name,
        )
      ) {
        arity(1);
        const fn: Record<string, (v: number) => number> = {
          ABS: Math.abs,
          INT: Math.floor,
          SQRT: Math.sqrt,
          LOG10: Math.log10,
          EXP: Math.exp,
          SIN: Math.sin,
          COS: Math.cos,
          TAN: Math.tan,
        };
        return finite(fn[name]!(n(0)));
      }
      if (name === 'POWER' || name === 'MOD') {
        arity(2);
        const a = n(0),
          b = n(1);
        if (name === 'POWER') return finite(a ** b);
        if (b === 0) return fail('#DIV/0!');
        return finite(a - b * Math.floor(a / b));
      }
      if (name === 'ROUND' || name === 'ROUNDUP' || name === 'ROUNDDOWN') {
        arity(2);
        const a = n(0),
          places = Math.trunc(n(1)),
          scale = 10 ** places;
        if (!Number.isFinite(scale) || scale === 0) return fail('#NUM!');
        const value = Math.abs(a) * scale;
        return finite(
          (Math.sign(a) *
            (name === 'ROUND'
              ? Math.round(value + Number.EPSILON)
              : name === 'ROUNDUP'
                ? Math.ceil(value)
                : Math.floor(value))) /
            scale,
        );
      }
      if (name === 'COUNTIF' || name === 'SUMIF') {
        arity(2, name === 'SUMIF' ? 3 : 2);
        const values = args[0]!(),
          criterion = arg(1),
          parts =
            typeof criterion === 'string'
              ? /^(<=|>=|<>|=|<|>)(.*)$/.exec(criterion)
              : null,
          op = parts?.[1] ?? '=',
          target = parts?.[2] ?? criterion;
        const matches = (v: CellResult) => {
          const c = compare(v, target);
          return op === '='
            ? c === 0
            : op === '<>'
              ? c !== 0
              : op === '<'
                ? c < 0
                : op === '>'
                  ? c > 0
                  : op === '<='
                    ? c <= 0
                    : c >= 0;
        };
        if (name === 'COUNTIF') return values.filter(matches).length;
        const sums = args[2] ? args[2]() : values;
        if (sums.length !== values.length) return fail('#VALUE!');
        return finite(
          values.reduce<number>(
            (total, v, i) => total + (matches(v) ? number(sums[i]!) : 0),
            0,
          ),
        );
      }
      const raw = args.flatMap((a) => a()).map(checked);
      if (name === 'CONCAT') return raw.map(text).join('');
      if (name === 'COUNTA') return raw.filter((v) => v !== '').length;
      if (name === 'AND' || name === 'OR') {
        if (!raw.length) return fail('#VALUE!');
        return Number(
          name === 'AND'
            ? raw.every((v) => number(v) !== 0)
            : raw.some((v) => number(v) !== 0),
        );
      }
      const values = raw.flatMap((v) =>
        typeof v === 'number'
          ? [v]
          : v.trim() &&
              /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(v.trim())
            ? [number(v)]
            : [],
      );
      if (name === 'COUNT') return values.length;
      if (name === 'PRODUCT')
        return values.length ? values.reduce((a, b) => finite(a * b), 1) : 0;
      if (name === 'MEDIAN') {
        if (!values.length) return fail('#NUM!');
        values.sort((a, b) => a - b);
        const i = Math.floor(values.length / 2);
        return values.length % 2
          ? values[i]!
          : finite((values[i - 1]! + values[i]!) / 2);
      }
      let sum = 0,
        min = Infinity,
        max = -Infinity;
      for (const v of values) {
        sum = finite(sum + v);
        min = Math.min(min, v);
        max = Math.max(max, v);
      }
      if (name === 'SUM') return sum;
      if (name === 'AVERAGE')
        return values.length ? finite(sum / values.length) : fail('#DIV/0!');
      return values.length ? (name === 'MIN' ? min : max) : 0;
    };
  }
}
export function validFormulaSyntax(value: string): boolean {
  try {
    if (!value.startsWith('=')) return false;
    new Parser(
      tokenize(value.slice(1)),
      () => 0,
      () => [],
    ).compile();
    return true;
  } catch {
    return false;
  }
}
export function evaluateFormula(
  value: string,
  cell: (address: string) => CellResult = () => fail('#REF!'),
  range: (start: string, end: string) => CellResult[] = () => fail('#REF!'),
): CellResult {
  try {
    return new Parser(
      tokenize(value.startsWith('=') ? value.slice(1) : value),
      cell,
      range,
    ).parse();
  } catch (e) {
    return e instanceof FormulaError ? e.code : '#ERROR!';
  }
}
export type FormulaSheet = {
  id: string;
  name: string;
  cells: readonly (readonly string[])[];
};
/** One dependency graph across the workbook, including cycles crossing sheet boundaries. */
export function evaluateWorkbook(
  sheets: readonly FormulaSheet[],
): Map<string, CellResult[][]> {
  const byName = new Map(
    sheets.map((sheet) => [sheet.name.toLowerCase(), sheet]),
  );
  const widths = new Map(
    sheets.map((sheet) => [
      sheet.id,
      sheet.cells.reduce((max, row) => Math.max(max, row.length), 0),
    ]),
  );
  const cache = new Map<string, CellResult>(),
    active = new Set<string>();
  const evaluate = (sheet: FormulaSheet, r: number, c: number): CellResult => {
    if (
      r < 0 ||
      c < 0 ||
      r >= sheet.cells.length ||
      c >= (widths.get(sheet.id) ?? 0)
    )
      return '#REF!';
    const key = JSON.stringify([sheet.id, r, c]);
    if (cache.has(key)) return cache.get(key)!;
    if (active.has(key)) return '#CYCLE!';
    const raw = sheet.cells[r]?.[c] ?? '';
    if (!raw.startsWith('=')) {
      cache.set(key, raw);
      return raw;
    }
    active.add(key);
    let result: CellResult;
    try {
      const resolve = (address: string, defaultSheet: FormulaSheet) => {
        const parsed = splitReference(address),
          target =
            parsed.sheet === undefined
              ? defaultSheet
              : byName.get(parsed.sheet.toLowerCase()),
          point = cellAddress(parsed.address);
        if (!target || !point) return fail('#REF!');
        return { target, point };
      };
      const ref = (address: string) => {
        const { target, point } = resolve(address, sheet);
        return evaluate(target, ...point);
      };
      const range = (a: string, b: string) => {
        const first = resolve(a, sheet),
          last = resolve(b, first.target);
        if (first.target.id !== last.target.id) return fail('#REF!');
        const start = first.point,
          end = last.point,
          target = first.target;
        const r0 = Math.min(start[0], end[0]),
          r1 = Math.max(start[0], end[0]),
          c0 = Math.min(start[1], end[1]),
          c1 = Math.max(start[1], end[1]);
        if (r1 >= target.cells.length || c1 >= (widths.get(target.id) ?? 0))
          return fail('#REF!');
        const cells: CellResult[] = [];
        for (let y = r0; y <= r1; y++)
          for (let x = c0; x <= c1; x++) cells.push(evaluate(target, y, x));
        return cells;
      };
      result = new Parser(tokenize(raw.slice(1)), ref, range).parse();
    } catch (error) {
      result = error instanceof FormulaError ? error.code : '#ERROR!';
    } finally {
      active.delete(key);
    }
    cache.set(key, result);
    return result;
  };
  return new Map(
    sheets.map((sheet) => [
      sheet.id,
      sheet.cells.map((row, r) => row.map((_, c) => evaluate(sheet, r, c))),
    ]),
  );
}
export function evaluateSheet(
  matrix: readonly (readonly string[])[],
): CellResult[][] {
  return evaluateWorkbook([
    { id: 'local', name: 'Sheet 1', cells: matrix },
  ]).get('local')!;
}
