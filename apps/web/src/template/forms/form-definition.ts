import {
  formExpressionValue,
  validExpressionName,
} from './expression-model.ts';
import { normalizeLocale } from './picker-model.ts';
import {
  decodeDateConstraints,
  normalizeScheduleField,
  scheduleFieldKinds,
  type DateConstraints,
  type ScheduleFieldKind,
} from './schedule-model.ts';
import {
  parseCIDR,
  parseIPRange,
  matrixValue,
  vectorValue,
  rationalValue,
  normalizeEmail,
  normalizeWebURL,
  dimensionsValue,
  matrixEditorLimit,
} from './engineering-model.ts';
import {
  decodePasswordPolicy,
  passwordChecks,
  type PasswordPolicy,
} from './password-model.ts';
import {
  decodeRules,
  resolveRules,
  ruleOrder,
  type FormRules,
} from './rule-model.ts';
import { parseStamp, type DisplayCalendar } from './calendar-model.ts';
import {
  normalizeIP,
  normalizeMAC,
  validCoordinates,
  parseJSON,
} from './special-model.ts';
import { validFormulaSyntax } from '../data/sheet-formula.ts';
import {
  normalizeMoney,
  validQuantity,
  measurementUnits,
  formatMask,
} from './quantity-model.ts';
import { parseHex, validGradient } from './color-model.ts';
import { validPeriod, validTimeRange } from './date-period.ts';
import { isJSON } from './structured-model.ts';
import { flattenTree, cascadeLevels, type TreeOption } from './hierarchy.ts';
import { validateFiles } from './model.ts';
import { validTemporalValue } from './temporal-model.ts';
export const builderTypes = [
  'autocomplete',
  'locale-code',
  'font',
  'icon',
  'zoned-datetime',
  'zoned-range',
  'recurrence',
  'cidr',
  'ip-range',
  'matrix',
  'vector',
  'fraction',
  'ratio',
  'dimension',
  'transfer',
  'clipboard',
  'text',
  'textarea',
  'email',
  'url',
  'number',
  'integer',
  'checkbox',
  'switch',
  'select',
  'multi-select',
  'radio',
  'date',
  'time',
  'repeater',
  'tel',
  'password',
  'ip',
  'mac',
  'json',
  'code',
  'query',
  'expression',
  'formula',
  'rich-text',
  'phone',
  'country',
  'location',
  'coordinates',
  'duration',
  'rating',
  'currency',
  'percent',
  'scientific',
  'slider',
  'range',
  'money',
  'measurement',
  'masked',
  'datetime-local',
  'month',
  'date-range',
  'multi-date',
  'week-period',
  'month-period',
  'quarter-period',
  'year-period',
  'time-range',
  'color',
  'gradient',
  'structured',
  'timezone',
  'region',
  'language',
  'currency-code',
  'tags',
  'checkbox-group',
  'tree-select',
  'cascade',
  'otp',
  'key-value',
  'files',
  'directory',
  'camera',
  'microphone',
  'screen',
] as const;
export type BuilderType = (typeof builderTypes)[number];
export type Scalar = string | number | boolean;
export type VisibilityRule = { field: string; equals: Scalar };
export const numericTypes: readonly BuilderType[] = [
  'number',
  'integer',
  'currency',
  'percent',
  'scientific',
  'slider',
  'duration',
  'rating',
];
export const optionTypes: readonly BuilderType[] = [
  'autocomplete',
  'transfer',
  'select',
  'multi-select',
  'radio',
  'checkbox-group',
];
export const arrayTypes: readonly BuilderType[] = [
  'transfer',
  'matrix',
  'vector',
  'repeater',
  'multi-select',
  'checkbox-group',
  'tags',
  'multi-date',
  'range',
  'tree-select',
  'cascade',
  'key-value',
  'files',
  'directory',
  'camera',
  'microphone',
];
export const objectTypes: readonly BuilderType[] = [
  'zoned-datetime',
  'zoned-range',
  'recurrence',
  'ip-range',
  'fraction',
  'ratio',
  'dimension',
  'coordinates',
  'money',
  'measurement',
  'gradient',
  'structured',
  'location',
  'date-range',
  'week-period',
  'month-period',
  'quarter-period',
  'year-period',
  'time-range',
  'screen',
];
export const expressionVariableType = (type: BuilderType) =>
  numericTypes.includes(type) ||
  ['checkbox', 'switch', 'text', 'textarea', 'select', 'radio'].includes(type);
export const isScalarType = (type: BuilderType) =>
  !arrayTypes.includes(type) && !objectTypes.includes(type);
export const textLengthTypes: readonly BuilderType[] = [
  'autocomplete',
  'cidr',
  'clipboard',
  'text',
  'textarea',
  'email',
  'url',
  'tel',
  'password',
  'code',
  'query',
  'expression',
  'rich-text',
  'formula',
  'json',
  'ip',
  'mac',
  'phone',
  'masked',
  'otp',
];
export type BuilderField = {
  expressionVariables?: string[];
  dateConstraints?: DateConstraints;
  matrixRows?: number;
  matrixColumns?: number;
  threeDimensional?: boolean;
  passwordPolicy?: PasswordPolicy;
  showPasswordGenerator?: boolean;
  showPasswordStrength?: boolean;
  rules?: FormRules;
  placeholder?: string;
  wide?: boolean;
  step?: number;
  unit?: string;
  minDate?: string;
  maxDate?: string;
  currencies?: string[];
  codeLanguage?:
    | 'text'
    | 'json'
    | 'javascript'
    | 'typescript'
    | 'sql'
    | 'html'
    | 'css'
    | 'xml'
    | 'yaml'
    | 'python'
    | 'markdown'
    | 'shell';
  id: string;
  name: string;
  label: string;
  type: BuilderType;
  description?: string;
  required?: boolean;
  min?: number;
  max?: number;
  options?: { value: string; label: string }[];
  children?: BuilderField[];
  visibleWhen?: VisibilityRule;
  readOnly?: boolean;
  defaultValue?: Scalar;
  mask?: string;
  calendar?: DisplayCalendar;
  codes?: string[];
  treeOptions?: TreeOption[];
  multiple?: boolean;
  accept?: string;
  maxBytes?: number;
  maxCount?: number;
  maxSeconds?: number;
  length?: number;
  allowOvernight?: boolean;
};
export type BuilderStep = { id: string; title: string; fields: BuilderField[] };
export type FormDefinition = {
  version: 1;
  title: string;
  steps: BuilderStep[];
};
export type ValidationIssue = {
  path: (string | number)[];
  code: 'required' | 'type' | 'range' | 'option' | 'format';
};
const safeName = (name: string) =>
  /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) &&
  !['__proto__', 'constructor', 'prototype'].includes(name);
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const scalar = (value: unknown): value is Scalar =>
  typeof value === 'string' ||
  typeof value === 'boolean' ||
  (typeof value === 'number' && Number.isFinite(value));
export function decodeDefinition(raw: unknown): FormDefinition {
  if (
    !record(raw) ||
    raw.version !== 1 ||
    typeof raw.title !== 'string' ||
    !raw.title.trim() ||
    !Array.isArray(raw.steps) ||
    !raw.steps.length
  )
    throw new Error('Invalid form definition');
  const allIds = new Set<string>();
  const uniqueId = (id: unknown) => {
    if (typeof id !== 'string' || !id || allIds.has(id))
      throw new Error('Duplicate or missing field/step id');
    allIds.add(id);
    return id;
  };
  function field(rawField: unknown): BuilderField {
    if (
      !record(rawField) ||
      typeof rawField.name !== 'string' ||
      !safeName(rawField.name) ||
      typeof rawField.label !== 'string' ||
      !rawField.label.trim() ||
      typeof rawField.type !== 'string' ||
      !builderTypes.includes(rawField.type as BuilderType)
    )
      throw new Error('Invalid field name, label or type');
    const type = rawField.type as BuilderType,
      id = uniqueId(rawField.id),
      out: BuilderField = {
        id,
        name: rawField.name,
        label: rawField.label.trim(),
        type,
      };
    if (rawField.description !== undefined) {
      if (typeof rawField.description !== 'string')
        throw new Error('Invalid description');
      out.description = rawField.description;
    }
    for (const key of [
      'required',
      'readOnly',
      'multiple',
      'allowOvernight',
      'wide',
      'showPasswordGenerator',
      'showPasswordStrength',
      'threeDimensional',
    ] as const) {
      if (rawField[key] !== undefined) {
        if (typeof rawField[key] !== 'boolean')
          throw new Error('Invalid field flag');
        out[key] = rawField[key];
      }
    }
    for (const key of ['min', 'max'] as const) {
      const n = rawField[key];
      if (n !== undefined) {
        if (
          typeof n !== 'number' ||
          !Number.isFinite(n) ||
          ((textLengthTypes.includes(type) ||
            (arrayTypes.includes(type) && type !== 'range')) &&
            (!Number.isInteger(n) || n < 0))
        )
          throw new Error('Invalid field bound');
        out[key] = n;
      }
    }
    if (out.min !== undefined && out.max !== undefined && out.min > out.max)
      throw new Error('Reversed field bounds');
    if (
      type === 'rating' &&
      out.max !== undefined &&
      (!Number.isSafeInteger(out.max) || out.max < 1)
    )
      throw new Error('Invalid rating bound');
    if (optionTypes.includes(type)) {
      if (!Array.isArray(rawField.options) || !rawField.options.length)
        throw new Error('Selection field requires options');
      const seen = new Set<string>();
      out.options = rawField.options.map((o) => {
        if (
          !record(o) ||
          typeof o.value !== 'string' ||
          !o.value ||
          seen.has(o.value) ||
          typeof o.label !== 'string' ||
          !o.label.trim()
        )
          throw new Error('Invalid or duplicate option');
        seen.add(o.value);
        return { value: o.value, label: o.label.trim() };
      });
    }
    for (const key of ['mask', 'accept', 'placeholder', 'unit'] as const) {
      if (rawField[key] !== undefined) {
        if (typeof rawField[key] !== 'string')
          throw new Error('Invalid field configuration');
        out[key] = rawField[key];
      }
    }
    for (const key of [
      'maxBytes',
      'maxCount',
      'maxSeconds',
      'length',
    ] as const) {
      if (rawField[key] !== undefined) {
        const n = rawField[key];
        if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 1)
          throw new Error('Invalid field limit');
        out[key] = n;
      }
    }
    for (const key of ['matrixRows', 'matrixColumns'] as const) {
      if (rawField[key] !== undefined) {
        const n = rawField[key];
        if (
          typeof n !== 'number' ||
          !Number.isSafeInteger(n) ||
          n < 1 ||
          n > matrixEditorLimit
        )
          throw new Error(
            `Matrix dimensions must be between 1 and ${matrixEditorLimit}`,
          );
        out[key] = n;
      }
    }
    if (rawField.expressionVariables !== undefined) {
      if (
        type !== 'expression' ||
        !Array.isArray(rawField.expressionVariables) ||
        rawField.expressionVariables.some(
          (v) => typeof v !== 'string' || !validExpressionName(v),
        ) ||
        new Set(rawField.expressionVariables).size !==
          rawField.expressionVariables.length
      )
        throw new Error('Invalid expression variable list');
      out.expressionVariables = [...rawField.expressionVariables];
    }
    if (rawField.passwordPolicy !== undefined) {
      if (type !== 'password')
        throw new Error('Password policy requires a password field');
      out.passwordPolicy = decodePasswordPolicy(rawField.passwordPolicy);
    }
    if (type === 'masked' && !out.mask) throw new Error('Mask is required');
    if (rawField.calendar !== undefined) {
      if (
        rawField.calendar !== 'gregory' &&
        rawField.calendar !== 'persian' &&
        rawField.calendar !== 'islamic-civil'
      )
        throw new Error('Invalid calendar');
      out.calendar = rawField.calendar;
    }
    if (['region', 'language', 'currency-code', 'locale-code'].includes(type)) {
      if (
        !Array.isArray(rawField.codes) ||
        !rawField.codes.length ||
        rawField.codes.some((c) => typeof c !== 'string' || !c.trim()) ||
        new Set(rawField.codes).size !== rawField.codes.length
      )
        throw new Error('Invalid code list');
      out.codes = [...rawField.codes];
    }
    if (type === 'locale-code') {
      const canonical = out.codes?.map(normalizeLocale);
      if (
        !canonical ||
        canonical.some((c) => !c) ||
        new Set(canonical).size !== canonical.length
      )
        throw new Error('Invalid locale list');
      out.codes = canonical as string[];
    }
    if ((type === 'font' || type === 'icon') && rawField.codes !== undefined) {
      if (
        !Array.isArray(rawField.codes) ||
        rawField.codes.some(
          (c) =>
            typeof c !== 'string' || !c.trim() || /[\x00-\x1f\x7f]/.test(c),
        )
      )
        throw new Error('Invalid picker codes');
      out.codes = [...new Set<string>(rawField.codes)];
    }
    if (type === 'tree-select' || type === 'cascade') {
      const seen = new Set<string>();
      function nodes(raw: unknown): TreeOption[] {
        if (!Array.isArray(raw) || !raw.length)
          throw new Error('Tree requires nodes');
        return raw.map((n) => {
          if (
            !record(n) ||
            typeof n.id !== 'string' ||
            !n.id ||
            seen.has(n.id) ||
            typeof n.label !== 'string' ||
            !n.label.trim()
          )
            throw new Error('Invalid tree node');
          seen.add(n.id);
          if (n.disabled !== undefined && typeof n.disabled !== 'boolean')
            throw new Error('Invalid tree node flag');
          return {
            id: n.id,
            label: n.label,
            disabled: n.disabled === true,
            children: n.children === undefined ? undefined : nodes(n.children),
          };
        });
      }
      out.treeOptions = nodes(rawField.treeOptions);
    }
    if (type === 'repeater') {
      if (!Array.isArray(rawField.children) || !rawField.children.length)
        throw new Error('Repeater requires fields');
      out.children = rawField.children.map(field);
      validateScope(out.children);
    }
    if (rawField.defaultValue !== undefined) {
      const v = rawField.defaultValue;
      if (
        !scalar(v) ||
        !isScalarType(type) ||
        type === 'password' ||
        type === 'otp' ||
        (['checkbox', 'switch'].includes(type) && typeof v !== 'boolean') ||
        (numericTypes.includes(type) && typeof v !== 'number') ||
        (!['checkbox', 'switch'].includes(type) &&
          !numericTypes.includes(type) &&
          typeof v !== 'string') ||
        ((type === 'select' || type === 'radio') &&
          !out.options?.some((o) => o.value === v))
      )
        throw new Error('Invalid default value');
      out.defaultValue = v;
    }
    if (rawField.visibleWhen !== undefined) {
      const rule = rawField.visibleWhen;
      if (
        !record(rule) ||
        typeof rule.field !== 'string' ||
        !scalar(rule.equals)
      )
        throw new Error('Invalid visibility rule');
      out.visibleWhen = { field: rule.field, equals: rule.equals };
    }
    if (rawField.rules !== undefined) {
      out.rules = decodeRules(rawField.rules);
      if (out.rules.computed && !isScalarType(type))
        throw new Error('Computed fields require a scalar field type');
      for (const option of Object.keys(out.rules.optionRules ?? {}))
        if (!out.options?.some((o) => o.value === option))
          throw new Error('Unknown option rule');
    }
    if (rawField.step !== undefined) {
      if (
        typeof rawField.step !== 'number' ||
        !Number.isFinite(rawField.step) ||
        rawField.step <= 0
      )
        throw new Error('Invalid step');
      out.step = rawField.step;
    }
    for (const key of ['minDate', 'maxDate'] as const)
      if (rawField[key] !== undefined) {
        const d = rawField[key];
        if (typeof d !== 'string' || !parseStamp(d))
          throw new Error('Invalid date bound');
        out[key] = d;
      }
    if (rawField.dateConstraints !== undefined) {
      if (!scheduleFieldKinds.includes(type as ScheduleFieldKind))
        throw new Error('Date constraints require a schedule field');
      out.dateConstraints = decodeDateConstraints(rawField.dateConstraints);
    }
    if (out.minDate && out.maxDate && out.minDate > out.maxDate)
      throw new Error('Reversed date bounds');
    if (rawField.currencies !== undefined) {
      if (
        !Array.isArray(rawField.currencies) ||
        !rawField.currencies.length ||
        rawField.currencies.some(
          (c) =>
            typeof c !== 'string' ||
            !Intl.supportedValuesOf('currency').includes(c),
        )
      )
        throw new Error('Invalid currency list');
      out.currencies = [...new Set(rawField.currencies)] as string[];
    }
    if (rawField.codeLanguage !== undefined) {
      if (
        typeof rawField.codeLanguage !== 'string' ||
        ![
          'text',
          'json',
          'javascript',
          'typescript',
          'sql',
          'html',
          'css',
          'xml',
          'yaml',
          'python',
          'markdown',
          'shell',
        ].includes(rawField.codeLanguage)
      )
        throw new Error('Invalid code language');
      out.codeLanguage = rawField.codeLanguage as BuilderField['codeLanguage'];
    }
    return out;
  }
  function validateScope(fields: BuilderField[]) {
    ruleOrder(fields);
    const names = new Map<string, BuilderField>();
    for (const f of fields) {
      if (names.has(f.name)) throw new Error(`Duplicate field name: ${f.name}`);
      names.set(f.name, f);
    }
    for (const f of fields) {
      for (const name of f.expressionVariables ?? []) {
        const target = names.get(name);
        if (
          !target ||
          target.name === f.name ||
          !expressionVariableType(target.type)
        )
          throw new Error(`Invalid expression variable: ${name}`);
      }
      const seen = new Set([f.name]);
      let current: BuilderField = f;
      while (current.visibleWhen) {
        const target = names.get(current.visibleWhen.field);
        if (!target || seen.has(target.name) || !isScalarType(target.type))
          throw new Error(`Invalid or cyclic visibility dependency: ${f.name}`);
        const expected = current.visibleWhen.equals;
        if (
          (numericTypes.includes(target.type) &&
            typeof expected !== 'number') ||
          (['checkbox', 'switch'].includes(target.type) &&
            typeof expected !== 'boolean') ||
          (!numericTypes.includes(target.type) &&
            !['checkbox', 'switch'].includes(target.type) &&
            typeof expected !== 'string')
        )
          throw new Error(`Visibility rule has incompatible value: ${f.name}`);
        seen.add(target.name);
        current = target;
      }
    }
  }
  const steps = raw.steps.map((step) => {
    if (
      !record(step) ||
      typeof step.title !== 'string' ||
      !step.title.trim() ||
      !Array.isArray(step.fields)
    )
      throw new Error('Invalid step');
    return {
      id: uniqueId(step.id),
      title: step.title.trim(),
      fields: step.fields.map(field),
    };
  });
  const fields = steps.flatMap((step) => step.fields);
  if (!fields.length) throw new Error('Form requires at least one field');
  validateScope(fields);
  return { version: 1, title: raw.title.trim(), steps };
}
export function isFieldVisible(
  field: BuilderField,
  scope: readonly BuilderField[],
  values: Record<string, unknown>,
): boolean {
  let current = field;
  const seen = new Set<string>();
  while (current.visibleWhen) {
    if (seen.has(current.name)) return false;
    seen.add(current.name);
    const rule = current.visibleWhen,
      target = scope.find((f) => f.name === rule.field);
    if (
      !target ||
      !Object.hasOwn(values, rule.field) ||
      values[rule.field] !== rule.equals
    )
      return false;
    current = target;
  }
  return true;
}
export function defaultFieldValue(field: BuilderField): unknown {
  if (field.defaultValue !== undefined) return field.defaultValue;
  if (field.type === 'range') return [field.min ?? 0, field.max ?? 100];
  if (arrayTypes.includes(field.type)) return [];
  if (objectTypes.includes(field.type))
    return field.type === 'structured'
      ? {}
      : field.type === 'location'
        ? { country: '', state: '', city: '' }
        : null;
  if (field.type === 'checkbox' || field.type === 'switch') return false;
  if (numericTypes.includes(field.type))
    return field.type === 'slider' ? (field.min ?? 0) : null;
  return '';
}
export function defaultScope(
  fields: readonly BuilderField[],
): Record<string, unknown> {
  return Object.fromEntries(
    fields.map((field) => [field.name, defaultFieldValue(field)]),
  );
}
export function validateDefinitionValues(
  definition: FormDefinition,
  values: unknown,
  context: Record<string, unknown> = {},
): { issues: ValidationIssue[]; data: Record<string, unknown> } {
  const issues: ValidationIssue[] = [];
  function scope(
    fields: BuilderField[],
    value: unknown,
    path: (string | number)[],
  ): Record<string, unknown> {
    if (!record(value)) {
      issues.push({ path, code: 'type' });
      return {};
    }
    const result: Record<string, unknown> = {};
    const resolved = resolveRules(fields, value, context),
      scopeValue = resolved.values;
    for (const original of fields) {
      const state = resolved.states[original.name]!;
      if (!state.visible) continue;
      const f = {
        ...original,
        required: state.required ?? original.required,
        min: state.min ?? original.min,
        max: state.max ?? original.max,
        options: original.options?.filter(
          (o) => !state.disabledOptions.includes(o.value),
        ),
      };
      if (state.invalid) {
        issues.push({ path: [...path, f.name], code: 'format' });
        continue;
      }
      const v = Object.hasOwn(scopeValue, f.name)
          ? scopeValue[f.name]
          : undefined,
        here = [...path, f.name],
        add = (code: ValidationIssue['code']) =>
          issues.push({ path: here, code });
      const arrayType = arrayTypes.includes(f.type);
      const stringType =
        isScalarType(f.type) &&
        !numericTypes.includes(f.type) &&
        !['checkbox', 'switch'].includes(f.type);
      const blank =
        v == null ||
        (stringType && typeof v === 'string' && !v.trim()) ||
        (arrayType && Array.isArray(v) && !v.length);
      if (blank && f.required) {
        add('required');
        continue;
      }
      if (f.type === 'repeater') {
        if (!Array.isArray(v)) {
          if (v != null) add('type');
          else if (f.min) add('range');
          continue;
        }
        if (
          v.length < (f.min ?? 0) ||
          (f.max !== undefined && v.length > f.max)
        )
          add('range');
        result[f.name] = v.map((row, index) =>
          scope(f.children ?? [], row, [...here, index]),
        );
        continue;
      }
      if (f.type === 'checkbox' || f.type === 'switch') {
        if (typeof v !== 'boolean') add('type');
        else if (f.required && !v) add('required');
        else result[f.name] = v;
        continue;
      }
      if (blank) {
        result[f.name] = v ?? defaultFieldValue(f);
        if (f.min && (textLengthTypes.includes(f.type) || arrayType))
          add('range');
        continue;
      }
      if (scheduleFieldKinds.includes(f.type as ScheduleFieldKind)) {
        const normalized = normalizeScheduleField(
          f.type as ScheduleFieldKind,
          v,
          f,
        );
        if (
          normalized === undefined ||
          (f.type === 'datetime-local' &&
            !validTemporalValue('datetime-local', normalized))
        )
          add('format');
        else if (
          f.type === 'multi-date' &&
          Array.isArray(normalized) &&
          (normalized.length < (f.min ?? 0) ||
            normalized.length > (f.max ?? Infinity))
        )
          add('range');
        else result[f.name] = normalized;
        continue;
      }
      if (numericTypes.includes(f.type)) {
        if (
          typeof v !== 'number' ||
          !Number.isFinite(v) ||
          (['integer', 'rating'].includes(f.type) && !Number.isInteger(v))
        )
          add('type');
        else if (
          (f.min !== undefined && v < f.min) ||
          (f.max !== undefined && v > f.max) ||
          (f.type === 'rating' && (v < 1 || v > (f.max ?? 5))) ||
          (f.type === 'duration' && v < 0) ||
          (f.type === 'slider' && (v < (f.min ?? 0) || v > (f.max ?? 100)))
        )
          add('range');
        else result[f.name] = v;
        continue;
      }
      if (
        f.type === 'multi-select' ||
        f.type === 'checkbox-group' ||
        f.type === 'transfer'
      ) {
        if (!Array.isArray(v) || v.some((item) => typeof item !== 'string'))
          add('type');
        else if (
          new Set(v).size !== v.length ||
          v.some((item) => !f.options?.some((o) => o.value === item))
        )
          add('option');
        else if (
          v.length < (f.min ?? 0) ||
          (f.max !== undefined && v.length > f.max)
        )
          add('range');
        else result[f.name] = v;
        continue;
      }
      if (arrayType || objectTypes.includes(f.type)) {
        const files = (x: unknown): x is File =>
          typeof File !== 'undefined' && x instanceof File;
        let valid = false;
        switch (f.type) {
          case 'matrix':
            valid = !!matrixValue(v, f.matrixRows, f.matrixColumns);
            break;
          case 'vector':
            valid = !!vectorValue(v, f.matrixColumns);
            break;
          case 'fraction':
          case 'ratio':
            valid = !!rationalValue(v);
            break;
          case 'ip-range':
            valid = !!parseIPRange(v);
            break;
          case 'dimension':
            valid = !!dimensionsValue(v, f.threeDimensional);
            break;
          case 'range':
            valid =
              Array.isArray(v) &&
              v.length === 2 &&
              v.every((n) => typeof n === 'number' && Number.isFinite(n)) &&
              v[0] >= (f.min ?? 0) &&
              v[1] <= (f.max ?? 100) &&
              v[0] <= v[1];
            break;
          case 'tags':
            valid =
              Array.isArray(v) &&
              v.every((x) => typeof x === 'string' && !!x.trim()) &&
              new Set(v).size === v.length;
            break;
          case 'multi-date':
            valid =
              Array.isArray(v) &&
              v.every(
                (x) =>
                  typeof x === 'string' &&
                  !!parseStamp(x) &&
                  (!f.minDate || x >= f.minDate) &&
                  (!f.maxDate || x <= f.maxDate),
              ) &&
              new Set(v).size === v.length;
            break;
          case 'tree-select':
            valid =
              Array.isArray(v) &&
              v.every((x) =>
                flattenTree(f.treeOptions ?? []).some(
                  (o) => o.value === x && !o.disabled,
                ),
              ) &&
              new Set(v).size === v.length &&
              (f.multiple || v.length <= 1);
            break;
          case 'cascade':
            valid =
              Array.isArray(v) &&
              v.every((x) => typeof x === 'string') &&
              cascadeLevels(f.treeOptions ?? [], v).filter(
                (level) => level.value,
              ).length === v.length;
            break;
          case 'key-value':
            valid =
              Array.isArray(v) &&
              v.every(
                (x) =>
                  record(x) &&
                  typeof x.key === 'string' &&
                  typeof x.value === 'string',
              );
            break;
          case 'files':
          case 'directory':
          case 'camera':
          case 'microphone':
            valid =
              Array.isArray(v) &&
              v.every(files) &&
              !validateFiles(v, {
                accept: f.accept,
                maxBytes: f.maxBytes,
                maxCount:
                  f.maxCount ??
                  (f.multiple || f.type === 'directory' ? undefined : 1),
              }).length;
            break;
          case 'screen':
            valid =
              files(v) &&
              !validateFiles([v], { accept: f.accept, maxBytes: f.maxBytes })
                .length;
            break;
          case 'coordinates':
            valid = validCoordinates(v);
            break;
          case 'money':
            valid =
              !!normalizeMoney(v) &&
              (!f.currencies ||
                f.currencies.includes((v as { currency: string }).currency));
            break;
          case 'measurement':
            valid = validQuantity(v, measurementUnits);
            break;
          case 'gradient':
            valid = validGradient(v);
            break;
          case 'structured':
            valid = isJSON(v);
            break;
          case 'location':
            valid =
              record(v) &&
              typeof v.country === 'string' &&
              typeof v.state === 'string' &&
              typeof v.city === 'string' &&
              (!f.required || (!!v.country && !!v.city)) &&
              (!(v.state || v.city) || !!v.country);
            break;
          case 'date-range':
          case 'week-period':
          case 'month-period':
          case 'quarter-period':
          case 'year-period':
            valid =
              validPeriod(v) &&
              (!f.minDate || v.start >= f.minDate) &&
              (!f.maxDate || v.end <= f.maxDate);
            break;
          case 'time-range':
            valid = validTimeRange(v, f.allowOvernight);
            break;
        }
        if (!valid) add('format');
        else if (
          Array.isArray(v) &&
          f.type !== 'range' &&
          (v.length < (f.min ?? 0) || (f.max !== undefined && v.length > f.max))
        )
          add('range');
        else
          result[f.name] =
            f.type === 'money'
              ? normalizeMoney(v)
              : f.type === 'matrix'
                ? matrixValue(v, f.matrixRows, f.matrixColumns)
                : f.type === 'vector'
                  ? vectorValue(v, f.matrixColumns)
                  : f.type === 'fraction' || f.type === 'ratio'
                    ? rationalValue(v)
                    : f.type === 'dimension'
                      ? dimensionsValue(v, f.threeDimensional)
                      : f.type === 'ip-range'
                        ? {
                            start: parseIPRange(v)!.start,
                            end: parseIPRange(v)!.end,
                          }
                        : v;
        continue;
      }
      if (typeof v !== 'string') {
        add('type');
        continue;
      }
      if (
        (f.type === 'radio' || f.type === 'select') &&
        !f.options?.some((o) => o.value === v)
      ) {
        add('option');
        continue;
      }
      if (
        (f.type === 'locale-code' &&
          (!normalizeLocale(v) || !f.codes?.includes(v))) ||
        (f.type === 'font' && /[\x00-\x1f\x7f]/.test(v)) ||
        (f.type === 'icon' &&
          (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v) ||
            (!!f.codes && !f.codes.includes(v))))
      ) {
        add('format');
        continue;
      }
      if (f.type === 'expression') {
        try {
          formExpressionValue(v, scopeValue, f.expressionVariables);
        } catch {
          add('format');
          continue;
        }
      }
      if (
        f.type === 'password' &&
        f.passwordPolicy &&
        !Object.values(passwordChecks(v, f.passwordPolicy)).every(Boolean)
      ) {
        add('format');
        continue;
      }
      if (f.type === 'email' && !normalizeEmail(v)) {
        add('format');
        continue;
      }
      if (
        (f.type === 'url' && !normalizeWebURL(v)) ||
        (f.type === 'cidr' && !parseCIDR(v))
      ) {
        add('format');
        continue;
      }
      if (
        (f.type === 'date' &&
          (!parseStamp(v) ||
            (!!f.minDate && v < f.minDate) ||
            (!!f.maxDate && v > f.maxDate))) ||
        (f.type === 'time' && !validTemporalValue('time', v))
      ) {
        add('format');
        continue;
      }
      if (
        (f.type === 'ip' && !normalizeIP(v)) ||
        (f.type === 'mac' && !normalizeMAC(v)) ||
        (f.type === 'json' && !parseJSON(v).ok) ||
        (f.type === 'formula' && !validFormulaSyntax(v)) ||
        (f.type === 'color' && !parseHex(v)) ||
        (f.type === 'masked' && !formatMask(v, f.mask ?? '').complete) ||
        (f.type === 'otp' &&
          (!/^\d+$/.test(v) || v.length !== (f.length ?? 6))) ||
        (f.type === 'phone' && !/^\+[1-9]\d{1,14}$/.test(v)) ||
        (f.type === 'country' && !/^[A-Z]{2}$/.test(v)) ||
        (['region', 'language', 'currency-code'].includes(f.type) &&
          !f.codes?.includes(v))
      ) {
        add('format');
        continue;
      }
      if (f.type === 'datetime-local' || f.type === 'month') {
        if (!validTemporalValue(f.type, v)) {
          add('format');
          continue;
        }
      }
      if (f.type === 'timezone') {
        try {
          new Intl.DateTimeFormat('en', { timeZone: v });
        } catch {
          add('format');
          continue;
        }
      }
      if (
        textLengthTypes.includes(f.type) &&
        ((f.min !== undefined && v.length < f.min) ||
          (f.max !== undefined && v.length > f.max))
      ) {
        add('range');
        continue;
      }
      result[f.name] =
        f.type === 'cidr'
          ? parseCIDR(v)!.canonical
          : f.type === 'email'
            ? normalizeEmail(v)
            : f.type === 'url'
              ? normalizeWebURL(v)
              : v;
    }
    return result;
  }
  const data = scope(
    definition.steps.flatMap((step) => step.fields),
    values,
    [],
  );
  return { issues, data };
}
/** Immutable path update for repeated fields. Reject dangerous property names. */
export function setObjectPath(
  source: Record<string, unknown>,
  path: string,
  value: unknown,
): Record<string, unknown> {
  const keys = path.split('.');
  if (keys.some((k) => !safeName(k))) throw new Error('Unsafe field path');
  function update(
    at: Record<string, unknown>,
    index: number,
  ): Record<string, unknown> {
    const k = keys[index]!;
    return {
      ...at,
      [k]:
        index === keys.length - 1
          ? value
          : update(
              record(at[k]) && Object.hasOwn(at, k)
                ? (at[k] as Record<string, unknown>)
                : {},
              index + 1,
            ),
    };
  }
  return update(source, 0);
}
