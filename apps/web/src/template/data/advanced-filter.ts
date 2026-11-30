import { parseDecimal } from '../forms/model.ts';
import { parseStamp } from '../forms/calendar-model.ts';

export type AdvancedKind = 'text' | 'number' | 'date' | 'set' | 'boolean';
export type Operator =
  | 'empty'
  | 'not-empty'
  | 'contains'
  | 'starts'
  | 'ends'
  | 'eq'
  | 'ne'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'last-days';
export type FilterCondition = {
  id: string;
  type: 'condition';
  field: string;
  operator: Operator;
  value: string;
};
export type FilterGroup = {
  id: string;
  type: 'group';
  join: 'and' | 'or';
  children: FilterNode[];
};
export type FilterNode = FilterGroup | FilterCondition;
export type AdvancedField = {
  id: string;
  label: string;
  kind: AdvancedKind;
  options?: readonly { value: string; label: string }[];
};
export const operatorsFor = (kind: AdvancedKind): Operator[] => [
  ...(
    {
      text: ['contains', 'starts', 'ends', 'eq', 'ne'],
      number: ['eq', 'ne', 'gt', 'gte', 'lt', 'lte'],
      date: ['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'last-days'],
      set: ['eq', 'ne'],
      boolean: ['eq', 'ne'],
    } as Record<AdvancedKind, Operator[]>
  )[kind],
  'empty',
  'not-empty',
];
export const needsValue = (op: Operator) =>
  op !== 'empty' && op !== 'not-empty';
const empty = (v: unknown) =>
  v === null ||
  v === undefined ||
  (typeof v === 'string' && !v.trim()) ||
  (Array.isArray(v) && !v.length);
const dateValue = (v: unknown): number | undefined => {
  if (v instanceof Date && Number.isFinite(v.getTime()))
    return parseStamp(v.toISOString().slice(0, 10))?.getTime();
  if (typeof v !== 'string') return;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return parseStamp(v)?.getTime();
  // Timestamps must identify an instant. Never interpret local strings in the host timezone.
  if (
    !/^\d{4}-\d{2}-\d{2}T.+(?:Z|[+-]\d{2}:\d{2})$/i.test(v) ||
    !parseStamp(v.slice(0, 10))
  )
    return;
  const d = new Date(v);
  return Number.isFinite(d.getTime())
    ? parseStamp(d.toISOString().slice(0, 10))?.getTime()
    : undefined;
};
const numeric = (v: unknown) =>
  typeof v === 'number' && Number.isFinite(v)
    ? v
    : typeof v === 'string'
      ? parseDecimal(v)
      : undefined;
export function validCondition(
  condition: FilterCondition,
  field: AdvancedField | undefined,
): boolean {
  if (!field || !operatorsFor(field.kind).includes(condition.operator))
    return false;
  if (!needsValue(condition.operator)) return true;
  if (condition.operator === 'last-days') {
    const days = parseDecimal(condition.value);
    return days !== undefined && Number.isSafeInteger(days) && days > 0;
  }
  if (field.kind === 'number')
    return parseDecimal(condition.value) !== undefined;
  if (field.kind === 'date') return !!parseStamp(condition.value);
  if (field.kind === 'boolean')
    return condition.value === 'true' || condition.value === 'false';
  if (field.kind === 'set')
    return !!field.options?.some((o) => o.value === condition.value);
  return !!condition.value.trim();
}
export function validateAdvancedFilter(
  root: FilterGroup,
  fields: readonly AdvancedField[],
): boolean {
  const byId = new Map(fields.map((f) => [f.id, f]));
  const seen = new Set<string>();
  const visit = (node: FilterNode, isRoot = false): boolean => {
    if (seen.has(node.id)) return false;
    seen.add(node.id);
    return node.type === 'condition'
      ? validCondition(node, byId.get(node.field))
      : (node.join === 'and' || node.join === 'or') &&
          (isRoot || node.children.length > 0) &&
          node.children.every((child) => visit(child));
  };
  return visit(root, true);
}
function compare(a: number, b: number, operator: Operator): boolean {
  switch (operator) {
    case 'eq':
      return a === b;
    case 'ne':
      return a !== b;
    case 'gt':
      return a > b;
    case 'gte':
      return a >= b;
    case 'lt':
      return a < b;
    case 'lte':
      return a <= b;
    default:
      return false;
  }
}
export function evaluateAdvancedFilter(
  root: FilterGroup,
  fields: readonly AdvancedField[],
  getValue: (field: string) => unknown,
  now = new Date(),
): boolean {
  const byId = new Map(fields.map((f) => [f.id, f]));
  const today = dateValue(now)!;
  const visit = (node: FilterNode): boolean => {
    if (node.type === 'group')
      return (
        !node.children.length ||
        (node.join === 'and'
          ? node.children.every(visit)
          : node.children.some(visit))
      );
    const field = byId.get(node.field);
    if (!field || !validCondition(node, field)) return false;
    const actual = getValue(node.field),
      op = node.operator;
    if (op === 'empty') return empty(actual);
    if (op === 'not-empty') return !empty(actual);
    if (empty(actual)) return false;
    if (field.kind === 'number') {
      const a = numeric(actual),
        b = parseDecimal(node.value);
      return a !== undefined && b !== undefined && compare(a, b, op);
    }
    if (field.kind === 'date') {
      const a = dateValue(actual);
      if (a === undefined) return false;
      if (op === 'last-days') {
        const days = parseDecimal(node.value)!;
        return a <= today && a >= today - (days - 1) * 86400000;
      }
      const b = dateValue(node.value);
      return b !== undefined && compare(a, b, op);
    }
    if (field.kind === 'boolean') {
      if (typeof actual !== 'boolean') return false;
      const same = actual === (node.value === 'true');
      return op === 'eq' ? same : !same;
    }
    if (field.kind === 'set') {
      const same = Array.isArray(actual)
        ? actual.some((v) => String(v) === node.value)
        : String(actual) === node.value;
      return op === 'eq' ? same : !same;
    }
    const a = String(actual).toLocaleLowerCase(),
      b = node.value.trim().toLocaleLowerCase();
    switch (op) {
      case 'eq':
        return a === b;
      case 'ne':
        return a !== b;
      case 'contains':
        return a.includes(b);
      case 'starts':
        return a.startsWith(b);
      case 'ends':
        return a.endsWith(b);
      default:
        return false;
    }
  };
  return visit(root);
}
