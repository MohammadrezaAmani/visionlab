import { ExpressionEditor } from './ExpressionEditor';
import {
  expressionScope,
  formExpressionValue,
  type ExpressionFunction,
} from './expression-model';
import { Autocomplete } from './Autocomplete';
import {
  LocalePicker,
  FontPicker,
  IconPicker,
  availableIconNames,
} from './SpecializedPickers';
import { normalizeLocale } from './picker-model';
import {
  ZonedDateTimePicker,
  ZonedDateTimeRangePicker,
  RecurrencePicker,
  type ZonedRangeDraft,
} from './ScheduleInputs';
import {
  normalizeScheduleField,
  scheduleFieldKinds,
  type ScheduleFieldKind,
  type DateConstraints,
  type CalendarEvent,
  type ZonedDateTime,
  type Recurrence,
} from './schedule-model';
import {
  CIDRInput,
  IPRangeInput,
  FormattedMACInput,
  MatrixInput,
  VectorInput,
  RationalInput,
  ValidatedTextInput,
  ClipboardInput,
  DimensionInput,
} from './EngineeringInputs';
import {
  parseCIDR,
  parseIPRange,
  matrixValue,
  vectorValue,
  rationalValue,
  dimensionsValue,
  normalizeEmail,
  normalizeWebURL,
  type IPRange,
  type NumberMatrix,
  type NumberVector,
  type Rational,
  type Dimensions,
} from './engineering-model';
import { TransferList } from './TransferList';
import { passwordChecks } from './password-model';
import { lazy, Suspense } from 'react';
import { FormulaEditor } from './FormulaEditor';
import { validFormulaSyntax } from '../data/sheet-formula';
import { LocationPicker, type GeoLocation } from './LocationPicker';
import { MediaRecorderInput } from './MediaRecorderInput';
const RichEditor = lazy(() =>
  import('./RichTextEditor').then((m) => ({ default: m.RichTextEditor })),
);
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { setObjectPath } from './form-definition';
import { PhoneInput, CountrySelect, normalizePhone } from './PhoneInput';
import type { CountryCode } from 'libphonenumber-js/max';
import { CodeInput } from './LazyCodeInput';
import type { CodeLanguage } from './CodeEditor';
import { StructuredInput } from './StructuredInput';
import { isJSON } from './structured-model';
import { GradientPicker } from './ColorPicker';
import { validGradient, parseHex, type Gradient } from './color-model';
import { MoneyInput, MeasurementInput, MaskedInput } from './QuantityInputs';
import {
  measurementUnits,
  validQuantity,
  normalizeMoney,
  formatMask,
  type Money,
  type Quantity,
  type Unit,
} from './quantity-model';
import { DatePeriodPicker, TimeRangePicker } from './PeriodInputs';
import { validPeriod, periodFor, validTimeRange } from './date-period';
import {
  IPInput,
  CoordinateInput,
  DurationInput,
  RatingInput,
  JSONInput,
} from './SpecialInputs';
import {
  normalizeIP,
  normalizeMAC,
  validCoordinates,
  parseJSON,
  type Coordinates,
} from './special-model';
import { ActionButton } from '@/template/ui/action-button';
import { TemporalInput } from './TemporalInput';
import { validTemporalValue } from './temporal-model';
import { SelectField } from '../ui/SelectField';
import { Slider } from '@/template/shadcn/slider';
import { Switch } from '@/template/shadcn/switch';
import { Checkbox } from '@/template/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/template/shadcn/radio-group';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  Controller,
  useForm,
  useWatch,
  type FieldValues,
  type Resolver,
} from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { Button } from '@/template/ui/Button';
import { Input } from '@/template/ui/Input';
import { Textarea } from '@/template/ui/Textarea';
import {
  FieldFrame,
  NumericInput,
  PasswordInput,
  SearchSelect,
  TagInput,
  FileDropzone,
  ColorInput,
  RangeInput,
  OtpInput,
  KeyValueInput,
  type Option,
} from './controls';
import { getPath } from './model';
import { CalendarPicker } from './CalendarPicker';
import type { DisplayCalendar } from './calendar-model';
import {
  TreeSelect,
  CascadingSelect,
  LocalizedCodeSelect,
  TimezoneSelect,
  type TreeOption,
} from './selectors';
export type FormValues = Record<string, unknown>;
export type FieldSpec = {
  name: string;
  label: string;
  description?: string;
  required?: boolean;
  type:
    | 'autocomplete'
    | 'locale-code'
    | 'font'
    | 'icon'
    | 'zoned-datetime'
    | 'zoned-range'
    | 'recurrence'
    | 'cidr'
    | 'ip-range'
    | 'matrix'
    | 'vector'
    | 'fraction'
    | 'ratio'
    | 'dimension'
    | 'transfer'
    | 'clipboard'
    | 'rich-text'
    | 'formula'
    | 'location'
    | 'repeater'
    | 'phone'
    | 'country'
    | 'query'
    | 'structured'
    | 'gradient'
    | 'money'
    | 'measurement'
    | 'masked'
    | 'week-period'
    | 'month-period'
    | 'quarter-period'
    | 'year-period'
    | 'time-range'
    | 'ip'
    | 'mac'
    | 'coordinates'
    | 'duration'
    | 'rating'
    | 'text'
    | 'email'
    | 'url'
    | 'tel'
    | 'password'
    | 'textarea'
    | 'json'
    | 'code'
    | 'expression'
    | 'number'
    | 'integer'
    | 'currency'
    | 'percent'
    | 'scientific'
    | 'select'
    | 'multi-select'
    | 'tree-select'
    | 'cascade'
    | 'timezone'
    | 'region'
    | 'language'
    | 'currency-code'
    | 'tags'
    | 'checkbox'
    | 'switch'
    | 'radio'
    | 'checkbox-group'
    | 'slider'
    | 'range'
    | 'date'
    | 'date-range'
    | 'multi-date'
    | 'time'
    | 'datetime-local'
    | 'month'
    | 'color'
    | 'otp'
    | 'files'
    | 'directory'
    | 'camera'
    | 'microphone'
    | 'screen'
    | 'key-value'
    | 'custom';
  expressionVariables?: readonly string[];
  expressionContext?: (values: FormValues) => FormValues;
  expressionFunctions?: Readonly<Record<string, ExpressionFunction>>;
  matrixRows?: number;
  matrixColumns?: number;
  threeDimensional?: boolean;
  children?: FieldSpec[];
  /** Dynamic field configuration and authoritative derived value. */
  resolve?: (values: FormValues) => {
    required?: boolean;
    disabled?: boolean;
    min?: number;
    max?: number;
    options?: Option[];
    computed?: boolean;
    value?: unknown;
    error?: string;
  };
  defaultItem?: FormValues | (() => FormValues);
  minItems?: number;
  maxItems?: number;
  placeholder?: string;
  options?: Option[] | ((values: FormValues) => Option[]);
  treeOptions?: TreeOption[] | ((values: FormValues) => TreeOption[]);
  codes?: string[];
  levelLabels?: string[];
  loadOptions?: (query: string, signal: AbortSignal) => Promise<Option[]>;
  calendar?: DisplayCalendar;
  dateConstraints?: DateConstraints;
  calendarEvents?: CalendarEvent[];
  minDate?: string;
  maxDate?: string;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  units?: readonly Unit[];
  currencies?: readonly string[];
  mask?: string;
  defaultCountry?: CountryCode;
  codeLanguage?: CodeLanguage;
  allowOvernight?: boolean;
  accept?: string;
  maxBytes?: number;
  maxCount?: number;
  maxSeconds?: number;
  multiple?: boolean;
  length?: number;
  passwordPolicy?: import('./password-model').PasswordPolicy;
  showPasswordGenerator?: boolean;
  showPasswordStrength?: boolean;
  visible?: (values: FormValues) => boolean;
  disabled?: boolean | ((values: FormValues) => boolean);
  wide?: boolean;
  render?: (args: {
    value: unknown;
    onChange: (value: unknown) => void;
    id: string;
    disabled: boolean;
    values: FormValues;
  }) => ReactNode;
};
export type FormStep = {
  id: string;
  title: string;
  fields: FieldSpec[];
};
export type FormPreset = {
  id: string;
  label: string;
  values: FormValues;
};
export type SchemaFormProps = {
  schema: z.ZodType;
  defaultValues: FormValues;
  steps: FormStep[];
  onSubmit: (values: FormValues) => void | Promise<void>;
  locale?: string;
  draft?: {
    key: string;
    version: number;
    include: string[];
  };
  presets?: FormPreset[];
  submitLabel?: string;
  onDirtyChange?: (dirty: boolean) => void;
  historyLimit?: number;
  readOnly?: boolean;
};
function containsPrivate(field: FieldSpec, types: Set<string>): boolean {
  return (
    types.has(field.type) ||
    !!field.children?.some((child) => containsPrivate(child, types))
  );
}
// Drafts are opt-in and whitelist top-level fields. Never serialize File/Blob or secret fields.
function draftValues(
  values: FormValues,
  include: string[],
  fields: FieldSpec[],
) {
  const privateTypes = new Set([
    'password',
    'otp',
    'files',
    'directory',
    'camera',
    'microphone',
    'screen',
  ]);
  return Object.fromEntries(
    include
      .filter(
        (key) =>
          !fields.some(
            (f) =>
              containsPrivate(f, privateTypes) &&
              (f.name === key || f.name.startsWith(key + '.')),
          ),
      )
      .flatMap((key) => {
        if (!Object.hasOwn(values, key)) return [];
        const value = values[key];
        try {
          const serialized = JSON.stringify(value, (_k, v) => {
            if (typeof Blob !== 'undefined' && v instanceof Blob)
              throw new Error('binary');
            return v;
          });
          return serialized === undefined
            ? []
            : [[key, JSON.parse(serialized)]];
        } catch {
          return [];
        }
      }),
  );
}
function getDraft(
  draft: SchemaFormProps['draft'],
  defaults: FormValues,
  fields: FieldSpec[],
) {
  if (!draft) return defaults;
  try {
    const saved = JSON.parse(localStorage.getItem(draft.key) || 'null');
    if (
      saved?.version === draft.version &&
      saved.values &&
      typeof saved.values === 'object' &&
      !Array.isArray(saved.values)
    )
      return {
        ...defaults,
        ...draftValues(saved.values, draft.include, fields),
      };
  } catch {}
  return defaults;
}
export function FieldControl({
  spec,
  value,
  change,
  id,
  disabled,
  locale,
  values,
  invalid,
  errors,
}: {
  spec: FieldSpec;
  value: unknown;
  change: (v: unknown) => void;
  id: string;
  disabled: boolean;
  locale: string;
  values: FormValues;
  invalid: boolean;
  errors?: unknown;
}) {
  const resolved = spec.resolve?.(values);
  if (resolved) {
    spec = {
      ...spec,
      required: resolved.required ?? spec.required,
      min: resolved.min ?? spec.min,
      max: resolved.max ?? spec.max,
      options: resolved.options ?? spec.options,
    };
    if (resolved.computed) value = resolved.value;
    disabled = disabled || !!resolved.disabled;
    invalid = invalid || !!resolved.error;
  }
  const text = typeof value === 'string' ? value : '';
  const arr = Array.isArray(value) ? (value as string[]) : [];
  const options =
    typeof spec.options === 'function'
      ? spec.options(values)
      : (spec.options ?? []);
  const fa = locale.startsWith('fa');
  const attrs = {
    id,
    disabled,
    'aria-invalid': invalid,
    placeholder: spec.placeholder,
    'aria-describedby': `${id}-hint ${id}-error`,
  };
  const schedule = {
    id,
    locale,
    disabled,
    calendar: spec.calendar,
    min: spec.minDate,
    max: spec.maxDate,
    constraints: spec.dateConstraints,
    events: spec.calendarEvents,
    invalid,
  };
  if (spec.type === 'autocomplete')
    return (
      <Autocomplete
        id={id}
        label={spec.label}
        placeholder={spec.placeholder}
        value={text}
        onChange={change}
        options={options}
        loadOptions={spec.loadOptions}
        locale={locale}
        disabled={disabled}
        invalid={invalid}
      />
    );
  if (spec.type === 'locale-code')
    return (
      <LocalePicker
        codes={spec.codes ?? []}
        id={id}
        value={text}
        onChange={change}
        locale={locale}
        disabled={disabled}
        invalid={invalid}
      />
    );
  if (spec.type === 'font')
    return (
      <FontPicker
        families={spec.codes}
        id={id}
        value={text}
        onChange={change}
        locale={locale}
        disabled={disabled}
        invalid={invalid}
      />
    );
  if (spec.type === 'icon')
    return (
      <IconPicker
        allowed={spec.codes}
        id={id}
        value={text}
        onChange={change}
        locale={locale}
        disabled={disabled}
        invalid={invalid}
      />
    );
  if (spec.type === 'zoned-datetime')
    return (
      <ZonedDateTimePicker
        {...schedule}
        value={
          value && typeof value === 'object' ? (value as ZonedDateTime) : null
        }
        onChange={change}
      />
    );
  if (spec.type === 'zoned-range')
    return (
      <ZonedDateTimeRangePicker
        {...schedule}
        value={
          value && typeof value === 'object' ? (value as ZonedRangeDraft) : null
        }
        onChange={change}
      />
    );
  if (spec.type === 'recurrence')
    return (
      <RecurrencePicker
        {...schedule}
        value={
          value && typeof value === 'object' ? (value as Recurrence) : null
        }
        onChange={change}
      />
    );
  if (spec.type === 'repeater')
    return (
      <RepeaterControl
        id={id}
        spec={spec}
        value={value}
        onChange={change}
        disabled={disabled}
        locale={locale}
        errors={errors}
      />
    );
  if (spec.type === 'custom')
    return spec.render?.({ value, onChange: change, id, disabled, values });
  if (spec.type === 'rich-text')
    return (
      <Suspense
        fallback={<p role="status">{fa ? 'در حال بارگذاری…' : 'Loading…'}</p>}
      >
        <RichEditor
          id={id}
          locale={locale}
          value={text}
          disabled={disabled}
          onChange={change}
        />
      </Suspense>
    );
  if (spec.type === 'expression')
    return (
      <ExpressionEditor
        id={id}
        locale={locale}
        value={text}
        disabled={disabled}
        invalid={invalid}
        onChange={change}
        variables={expressionScope(
          spec.expressionContext?.(values) ?? values,
          spec.expressionVariables ?? [],
        )}
        variableNames={spec.expressionVariables}
        functions={spec.expressionFunctions}
      />
    );
  if (spec.type === 'formula')
    return (
      <FormulaEditor
        id={id}
        locale={locale}
        value={text}
        disabled={disabled}
        onChange={change}
      />
    );
  if (spec.type === 'location')
    return (
      <LocationPicker
        id={id}
        locale={locale}
        disabled={disabled}
        value={
          value && typeof value === 'object'
            ? (value as GeoLocation)
            : { country: '', state: '', city: '' }
        }
        onChange={change}
      />
    );
  if (spec.type === 'phone')
    return (
      <PhoneInput
        id={id}
        locale={locale}
        disabled={disabled}
        defaultCountry={spec.defaultCountry}
        value={text}
        onChange={change}
      />
    );
  if (spec.type === 'country')
    return (
      <CountrySelect
        id={id}
        locale={locale}
        disabled={disabled}
        value={text}
        onChange={change}
      />
    );
  if (spec.type === 'code' || spec.type === 'query')
    return (
      <CodeInput
        id={id}
        locale={locale}
        disabled={disabled}
        language={spec.type === 'query' ? 'sql' : spec.codeLanguage}
        value={text}
        onChange={change}
      />
    );
  if (spec.type === 'structured')
    return (
      <StructuredInput
        id={id}
        locale={locale}
        disabled={disabled}
        value={isJSON(value) ? value : null}
        onChange={change}
      />
    );
  if (spec.type === 'gradient')
    return (
      <GradientPicker
        id={id}
        locale={locale}
        disabled={disabled}
        value={
          value &&
          typeof value === 'object' &&
          Array.isArray((value as Gradient).stops) &&
          (value as Gradient).stops.every(
            (s) =>
              s &&
              typeof s.id === 'string' &&
              typeof s.color === 'string' &&
              Number.isFinite(s.position),
          )
            ? (value as Gradient)
            : {
                angle: 90,
                stops: [
                  { id: 'start', position: 0, color: '#000000' },
                  { id: 'end', position: 100, color: '#ffffff' },
                ],
              }
        }
        onChange={change}
      />
    );
  if (spec.type === 'money')
    return (
      <MoneyInput
        id={id}
        locale={locale}
        disabled={disabled}
        currencies={spec.currencies}
        value={
          value &&
          typeof value === 'object' &&
          typeof (value as Money).amount === 'string' &&
          typeof (value as Money).currency === 'string'
            ? (value as Money)
            : { amount: '', currency: spec.currencies?.[0] ?? 'USD' }
        }
        onChange={change}
      />
    );
  if (spec.type === 'measurement')
    return (
      <MeasurementInput
        id={id}
        locale={locale}
        disabled={disabled}
        units={spec.units ?? measurementUnits}
        value={
          value && typeof value === 'object'
            ? (value as Quantity)
            : { value: null, unit: spec.units?.[0]?.id ?? 'm' }
        }
        onChange={change}
      />
    );
  if (spec.type === 'masked')
    return (
      <MaskedInput
        id={id}
        disabled={disabled}
        mask={spec.mask ?? ''}
        value={text}
        onChange={change}
      />
    );
  if (spec.type === 'time-range')
    return (
      <TimeRangePicker
        id={id}
        locale={locale}
        disabled={disabled}
        overnight={spec.allowOvernight}
        value={
          value && typeof value === 'object'
            ? (value as { start: string; end: string })
            : { start: '', end: '' }
        }
        onChange={change}
      />
    );
  if (
    spec.type === 'week-period' ||
    spec.type === 'month-period' ||
    spec.type === 'quarter-period' ||
    spec.type === 'year-period'
  )
    return (
      <DatePeriodPicker
        id={id}
        locale={locale}
        disabled={disabled}
        calendar={spec.calendar}
        kind={spec.type.split('-')[0] as 'week' | 'month' | 'quarter' | 'year'}
        value={validPeriod(value) ? value : null}
        onChange={change}
      />
    );
  const shared = { id, disabled, locale, invalid, label: spec.label };
  if (spec.type === 'cidr')
    return <CIDRInput {...shared} value={text} onChange={change} />;
  if (spec.type === 'ip-range')
    return (
      <IPRangeInput
        {...shared}
        value={
          value && typeof value === 'object'
            ? (value as IPRange)
            : { start: '', end: '' }
        }
        onChange={change}
      />
    );
  if (spec.type === 'matrix')
    return (
      <MatrixInput
        {...shared}
        rows={spec.matrixRows}
        columns={spec.matrixColumns}
        value={Array.isArray(value) ? (value as NumberMatrix) : []}
        onChange={change}
      />
    );
  if (spec.type === 'vector')
    return (
      <VectorInput
        {...shared}
        length={spec.matrixColumns}
        value={Array.isArray(value) ? (value as NumberVector) : []}
        onChange={change}
      />
    );
  if (spec.type === 'fraction' || spec.type === 'ratio')
    return (
      <RationalInput
        {...shared}
        ratio={spec.type === 'ratio'}
        value={
          value && typeof value === 'object'
            ? (value as Rational)
            : { numerator: '', denominator: '' }
        }
        onChange={change}
      />
    );
  if (spec.type === 'dimension')
    return (
      <DimensionInput
        {...shared}
        value={
          value && typeof value === 'object'
            ? (value as Dimensions)
            : {
                width: null,
                height: null,
                ...(spec.threeDimensional ? { depth: null } : {}),
                unit: 'cm',
              }
        }
        onChange={change}
      />
    );
  if (spec.type === 'transfer')
    return (
      <TransferList
        {...shared}
        options={options}
        maximum={spec.max}
        value={arr}
        onChange={change}
      />
    );
  if (spec.type === 'clipboard')
    return (
      <ClipboardInput
        {...attrs}
        locale={locale}
        value={text}
        onChange={change}
      />
    );
  if (spec.type === 'email' || spec.type === 'url')
    return (
      <ValidatedTextInput
        {...shared}
        kind={spec.type}
        value={text}
        onChange={change}
        placeholder={spec.placeholder}
      />
    );
  if (spec.type === 'mac')
    return <FormattedMACInput {...shared} value={text} onChange={change} />;
  if (spec.type === 'ip') {
    return (
      <IPInput {...attrs} locale={locale} value={text} onChange={change} />
    );
  }
  if (spec.type === 'coordinates')
    return (
      <CoordinateInput
        id={id}
        disabled={disabled}
        locale={locale}
        value={
          value && typeof value === 'object'
            ? (value as Coordinates)
            : { latitude: null, longitude: null }
        }
        onChange={change}
      />
    );
  if (spec.type === 'duration')
    return (
      <DurationInput
        id={id}
        disabled={disabled}
        locale={locale}
        value={
          typeof value === 'number' || typeof value === 'string' ? value : null
        }
        onChange={change}
        min={spec.min}
        max={spec.max}
      />
    );
  if (spec.type === 'rating')
    return (
      <RatingInput
        id={id}
        disabled={disabled}
        locale={locale}
        label={spec.label}
        value={typeof value === 'number' ? value : null}
        max={spec.max}
        onChange={change}
      />
    );
  if (spec.type === 'json')
    return (
      <JSONInput
        id={id}
        value={text}
        onChange={change}
        disabled={disabled}
        locale={locale}
        invalid={invalid}
      />
    );
  if (spec.type === 'password')
    return (
      <PasswordInput
        {...attrs}
        locale={locale}
        value={text}
        onValueChange={change}
        policy={spec.passwordPolicy}
        showStrength={spec.showPasswordStrength ?? true}
        showGenerator={spec.showPasswordGenerator ?? false}
      />
    );
  if (
    ['number', 'integer', 'currency', 'percent', 'scientific'].includes(
      spec.type,
    )
  )
    return (
      <NumericInput
        {...attrs}
        value={
          typeof value === 'number' || typeof value === 'string'
            ? value
            : undefined
        }
        onChange={(v) => change(v ?? null)}
        onInvalid={change}
        locale={locale}
        integer={spec.type === 'integer'}
        min={spec.min}
        max={spec.max}
        step={spec.step}
        unit={spec.unit ?? (spec.type === 'percent' ? '%' : undefined)}
      />
    );
  if (spec.type === 'select' || spec.type === 'multi-select')
    return (
      <SearchSelect
        id={id}
        locale={locale}
        disabled={disabled}
        options={options}
        loadOptions={spec.loadOptions}
        multiple={spec.type === 'multi-select'}
        value={spec.type === 'select' ? (text ? [text] : []) : arr}
        onChange={(v) => change(spec.type === 'select' ? (v[0] ?? '') : v)}
        placeholder={spec.placeholder}
      />
    );
  if (spec.type === 'tree-select' || spec.type === 'cascade') {
    const nodes =
      typeof spec.treeOptions === 'function'
        ? spec.treeOptions(values)
        : (spec.treeOptions ?? []);
    return spec.type === 'cascade' ? (
      <CascadingSelect
        id={id}
        nodes={nodes}
        value={arr}
        onChange={change}
        labels={spec.levelLabels}
        locale={locale}
        disabled={disabled}
      />
    ) : (
      <TreeSelect
        id={id}
        nodes={nodes}
        value={arr}
        onChange={change}
        multiple={spec.multiple}
        locale={locale}
        disabled={disabled}
      />
    );
  }
  if (spec.type === 'timezone')
    return (
      <TimezoneSelect
        id={id}
        locale={locale}
        disabled={disabled}
        value={text}
        onChange={change}
      />
    );
  if (
    spec.type === 'region' ||
    spec.type === 'language' ||
    spec.type === 'currency-code'
  )
    return (
      <LocalizedCodeSelect
        id={id}
        kind={spec.type === 'currency-code' ? 'currency' : spec.type}
        codes={spec.codes ?? []}
        value={text}
        onChange={change}
        locale={locale}
        disabled={disabled}
      />
    );
  if (spec.type === 'tags')
    return (
      <TagInput
        id={id}
        locale={locale}
        disabled={disabled}
        value={arr}
        onChange={change}
      />
    );
  if (spec.type === 'key-value')
    return (
      <KeyValueInput
        locale={locale}
        disabled={disabled}
        value={
          Array.isArray(value)
            ? (value as {
                key: string;
                value: string;
              }[])
            : []
        }
        onChange={change}
      />
    );
  if (spec.type === 'camera' || spec.type === 'microphone')
    return (
      <div className="tpl-stack">
        <MediaRecorderInput
          mode={spec.type}
          locale={locale}
          disabled={disabled}
          maxBytes={spec.maxBytes}
          maxSeconds={spec.maxSeconds}
          onChange={(file) =>
            change(
              spec.multiple
                ? [...(Array.isArray(value) ? value : []), file]
                : [file],
            )
          }
        />
        <FileDropzone
          id={id}
          locale={locale}
          value={Array.isArray(value) ? (value as File[]) : []}
          onChange={change}
          disabled={disabled}
          accept={
            spec.accept ??
            (spec.type === 'camera' ? 'video/*,image/*' : 'audio/*')
          }
          maxBytes={spec.maxBytes}
          maxCount={spec.maxCount}
          multiple={spec.multiple}
        />
      </div>
    );
  if (['files', 'directory'].includes(spec.type))
    return (
      <FileDropzone
        id={id}
        locale={locale}
        value={Array.isArray(value) ? (value as File[]) : []}
        onChange={change}
        disabled={disabled}
        accept={spec.accept}
        maxBytes={spec.maxBytes}
        maxCount={spec.maxCount}
        multiple={spec.multiple}
        directory={spec.type === 'directory'}
        view={
          spec.type === 'files' &&
          spec.accept?.split(',').every((p) => p.trim().startsWith('image/'))
            ? 'gallery'
            : 'list'
        }
      />
    );
  if (spec.type === 'screen')
    return (
      <MediaRecorderInput
        mode="screen"
        locale={locale}
        disabled={disabled}
        maxBytes={spec.maxBytes}
        maxSeconds={spec.maxSeconds}
        onChange={change}
      />
    );
  if (spec.type === 'date')
    return (
      <CalendarPicker
        id={id}
        locale={locale}
        calendar={spec.calendar}
        min={spec.minDate}
        max={spec.maxDate}
        constraints={spec.dateConstraints}
        events={spec.calendarEvents}
        disabled={disabled}
        value={text ? [text] : []}
        onChange={(dates) => change(dates[0] ?? '')}
      />
    );
  if (spec.type === 'multi-date')
    return (
      <CalendarPicker
        id={id}
        locale={locale}
        calendar={spec.calendar}
        min={spec.minDate}
        max={spec.maxDate}
        constraints={spec.dateConstraints}
        events={spec.calendarEvents}
        disabled={disabled}
        mode="multiple"
        value={arr}
        onChange={change}
      />
    );
  if (spec.type === 'date-range') {
    const range =
      value && typeof value === 'object'
        ? (value as { start?: string; end?: string })
        : {};
    return (
      <CalendarPicker
        id={id}
        locale={locale}
        calendar={spec.calendar}
        min={spec.minDate}
        max={spec.maxDate}
        constraints={spec.dateConstraints}
        events={spec.calendarEvents}
        disabled={disabled}
        mode="range"
        value={[range.start, range.end].filter((d): d is string => !!d)}
        onChange={(dates) =>
          change({ start: dates[0] ?? '', end: dates[1] ?? '' })
        }
      />
    );
  }
  if (spec.type === 'color')
    return (
      <ColorInput
        id={id}
        locale={locale}
        disabled={disabled}
        value={text}
        onChange={change}
      />
    );
  if (spec.type === 'otp')
    return (
      <OtpInput
        id={id}
        disabled={disabled}
        length={spec.length}
        value={text}
        onChange={change}
        invalid={invalid}
        locale={locale}
      />
    );
  if (spec.type === 'range')
    return (
      <RangeInput
        id={id}
        disabled={disabled}
        locale={locale}
        value={
          Array.isArray(value)
            ? (value as [number, number])
            : [spec.min ?? 0, spec.max ?? 100]
        }
        min={spec.min ?? 0}
        max={spec.max ?? 100}
        step={spec.step}
        onChange={change}
      />
    );
  if (spec.type === 'slider')
    return (
      <div className="tpl-range">
        <Slider
          {...attrs}
          aria-label={spec.label}
          min={spec.min ?? 0}
          max={spec.max ?? 100}
          step={spec.step ?? 1}
          value={[typeof value === 'number' ? value : (spec.min ?? 0)]}
          onValueChange={(v) => change(v[0] ?? spec.min ?? 0)}
        />
        <output>{String(value ?? spec.min ?? 0)}</output>
      </div>
    );
  if (spec.type === 'checkbox' || spec.type === 'switch')
    return (
      <label className="tpl-switch-row">
        {spec.type === 'switch' ? (
          <Switch
            {...attrs}
            checked={value === true}
            onCheckedChange={change}
          />
        ) : (
          <Checkbox
            {...attrs}
            checked={value === true}
            onCheckedChange={(v) => change(v === true)}
          />
        )}
        {value === true ? (fa ? 'فعال' : 'On') : fa ? 'غیرفعال' : 'Off'}
      </label>
    );
  if (spec.type === 'radio' || spec.type === 'checkbox-group')
    return spec.type === 'radio' ? (
      <RadioGroup
        id={id}
        className="tpl-check-list"
        aria-label={spec.label}
        aria-invalid={invalid}
        disabled={disabled}
        value={text}
        onValueChange={change}
        dir={/^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr'}
      >
        {options.map((o, i) => (
          <label key={o.value} htmlFor={`${id}-${i}`}>
            <RadioGroupItem
              id={`${id}-${i}`}
              value={o.value}
              disabled={o.disabled}
            />
            {o.label}
          </label>
        ))}
      </RadioGroup>
    ) : (
      <div
        role="group"
        id={id}
        className="tpl-check-list"
        aria-label={spec.label}
        aria-invalid={invalid}
      >
        {options.map((o, i) => (
          <label key={o.value} htmlFor={`${id}-${i}`}>
            <Checkbox
              id={`${id}-${i}`}
              disabled={disabled || o.disabled}
              checked={arr.includes(o.value)}
              onCheckedChange={(v) =>
                change(
                  v === true
                    ? [...new Set([...arr, o.value])]
                    : arr.filter((x) => x !== o.value),
                )
              }
            />
            {o.label}
          </label>
        ))}
      </div>
    );
  if (spec.type === 'textarea')
    return (
      <Textarea
        {...attrs}
        rows={3}
        value={text}
        onChange={(e) => change(e.target.value)}
      />
    );
  if (
    spec.type === 'time' ||
    spec.type === 'datetime-local' ||
    spec.type === 'month'
  )
    return (
      <TemporalInput
        {...attrs}
        locale={locale}
        calendar={spec.calendar}
        minDate={spec.minDate}
        maxDate={spec.maxDate}
        constraints={spec.dateConstraints}
        events={spec.calendarEvents}
        kind={spec.type}
        value={text}
        onChange={change}
      />
    );
  return (
    <Input
      {...attrs}
      type={spec.type === 'tel' ? 'tel' : 'text'}
      value={text}
      onChange={(e) => change(e.target.value)}
    />
  );
}
function errorMessage(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return;
  const own = error as Record<string, unknown>;
  if (typeof own.message === 'string') return own.message;
  const root = own.root;
  if (
    root &&
    typeof root === 'object' &&
    typeof (root as Record<string, unknown>).message === 'string'
  )
    return (root as { message: string }).message;
}
/** Each repeated row has a stable UI identity. Row values are controlled and remain plain domain objects. */
function RepeaterControl({
  id,
  spec,
  value,
  onChange,
  disabled,
  locale,
  errors,
}: {
  id: string;
  spec: FieldSpec;
  value: unknown;
  onChange: (v: unknown) => void;
  disabled: boolean;
  locale: string;
  errors?: unknown;
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const rows = Array.isArray(value)
    ? value.map((row) =>
        row && typeof row === 'object' && !Array.isArray(row)
          ? (row as FormValues)
          : {},
      )
    : [];
  const keys = useRef<string[]>([]);
  while (keys.current.length < rows.length)
    keys.current.push(crypto.randomUUID());
  if (keys.current.length > rows.length)
    keys.current = keys.current.slice(0, rows.length);
  const children = spec.children ?? [],
    minimum = spec.minItems ?? 0,
    maximum = spec.maxItems;
  function add() {
    if (disabled || (maximum !== undefined && rows.length >= maximum)) return;
    const item =
      typeof spec.defaultItem === 'function'
        ? spec.defaultItem()
        : (spec.defaultItem ?? {});
    keys.current.push(crypto.randomUUID());
    onChange([...rows, structuredClone(item)]);
  }
  function remove(index: number) {
    if (disabled || rows.length <= minimum) return;
    keys.current.splice(index, 1);
    onChange(rows.filter((_, i) => i !== index));
  }
  function move(index: number, delta: number) {
    const target = index + delta;
    if (disabled || target < 0 || target >= rows.length) return;
    const next = [...rows];
    [next[index], next[target]] = [next[target]!, next[index]!];
    [keys.current[index], keys.current[target]] = [
      keys.current[target]!,
      keys.current[index]!,
    ];
    onChange(next);
  }
  return (
    <div id={id} className="ds-repeater" role="group" aria-label={spec.label}>
      <div className="ds-repeater-summary">
        <span>
          {new Intl.NumberFormat(locale).format(rows.length)}{' '}
          {t('ردیف', 'rows')}
          {maximum !== undefined
            ? ` / ${new Intl.NumberFormat(locale).format(maximum)}`
            : ''}
        </span>
        {minimum > 0 && (
          <small>
            {t('حداقل', 'Minimum')}: {minimum}
          </small>
        )}
      </div>
      {rows.map((row, index) => (
        <section className="ds-repeater-row" key={keys.current[index]}>
          <header>
            <strong>
              {t('ردیف', 'Row')}{' '}
              {new Intl.NumberFormat(locale).format(index + 1)}
            </strong>
            <div className="tpl-row">
              <Button
                size="icon"
                variant="ghost"
                type="button"
                disabled={disabled || index === 0}
                aria-label={t('انتقال به بالا', 'Move up')}
                onClick={() => move(index, -1)}
              >
                <ArrowUp size={15} />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                type="button"
                disabled={disabled || index === rows.length - 1}
                aria-label={t('انتقال به پایین', 'Move down')}
                onClick={() => move(index, 1)}
              >
                <ArrowDown size={15} />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                type="button"
                disabled={disabled || rows.length <= minimum}
                aria-label={t('حذف ردیف', 'Delete row')}
                onClick={() => remove(index)}
              >
                <Trash2 size={15} />
              </Button>
            </div>
          </header>
          <div className="tpl-form-grid">
            {children
              .filter((child) => !child.visible || child.visible(row))
              .map((child) => {
                const fieldId = `${id}-${keys.current[index]}-${child.name}`,
                  error = getPath(errors, `${index}.${child.name}`);
                return (
                  <div
                    key={child.name}
                    className={
                      child.wide || child.type === 'repeater'
                        ? 'tpl-wide'
                        : undefined
                    }
                  >
                    <FieldFrame
                      id={fieldId}
                      label={child.label}
                      required={child.resolve?.(row).required ?? child.required}
                      description={child.description}
                      error={errorMessage(error) ?? child.resolve?.(row).error}
                    >
                      <FieldControl
                        spec={child}
                        id={fieldId}
                        value={getPath(row, child.name)}
                        change={(next) =>
                          onChange(
                            rows.map((item, i) =>
                              i === index
                                ? setObjectPath(item, child.name, next)
                                : item,
                            ),
                          )
                        }
                        values={row}
                        disabled={
                          disabled ||
                          (typeof child.disabled === 'function'
                            ? child.disabled(row)
                            : !!child.disabled)
                        }
                        locale={locale}
                        invalid={!!error}
                        errors={error}
                      />
                    </FieldFrame>
                  </div>
                );
              })}
          </div>
        </section>
      ))}
      {!rows.length && (
        <div className="ds-repeater-empty">
          {t('هنوز ردیفی ثبت نشده است.', 'No rows yet.')}
        </div>
      )}
      <Button
        type="button"
        variant="outline"
        disabled={
          disabled ||
          !children.length ||
          (maximum !== undefined && rows.length >= maximum)
        }
        onClick={add}
      >
        <Plus size={16} />
        {t('افزودن ردیف', 'Add row')}
      </Button>
    </div>
  );
}
export function SchemaForm({
  schema,
  defaultValues,
  steps,
  onSubmit,
  locale = 'en',
  draft,
  presets,
  submitLabel,
  onDirtyChange,
  historyLimit = 50,
  readOnly = false,
}: SchemaFormProps) {
  const fa = locale.startsWith('fa'),
    t = (a: string, b: string) => (fa ? a : b);
  const baseId = useId();
  const fields = steps.flatMap((s) => s.fields);
  const [initial] = useState(() => getDraft(draft, defaultValues, fields));
  const form = useForm<FormValues>({
    defaultValues: initial,
    resolver: zodResolver(
      schema as z.ZodType<FieldValues, FieldValues>,
    ) as Resolver<FormValues>,
    mode: 'onBlur',
    shouldUnregister: false,
  });
  const values = useWatch({ control: form.control }) as FormValues;
  const [step, setStep] = useState(0);
  const [failure, setFailure] = useState('');
  const [focusField, setFocusField] = useState<string | null>(null);
  useEffect(() => {
    if (!focusField) return;
    const element = document.getElementById(`${baseId}-${focusField}`);
    if (element) {
      if (element.matches('input,textarea,button,select,[tabindex]'))
        element.focus();
      else
        element
          .querySelector<HTMLElement>('input,textarea,button,select,[tabindex]')
          ?.focus();
    }
    setFocusField(null);
  }, [focusField, step, baseId]);
  const [saved, setSaved] = useState('');
  const history = useRef<FormValues[]>([initial]);
  const pos = useRef(0);
  const replay = useRef(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  const dirty = form.formState.isDirty;
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);
  useEffect(() => {
    const sub = form.watch((_value, info) => {
      if (replay.current || !info.name) return;
      const snapshot = structuredClone(form.getValues());
      history.current = history.current.slice(0, pos.current + 1);
      history.current.push(snapshot);
      if (history.current.length > Math.max(2, historyLimit))
        history.current.shift();
      pos.current = history.current.length - 1;
      setHistoryVersion((v) => v + 1);
    });
    return () => sub.unsubscribe();
  }, [form, historyLimit]);
  useEffect(() => {
    if (!draft) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          draft.key,
          JSON.stringify({
            version: draft.version,
            values: draftValues(form.getValues(), draft.include, fields),
          }),
        );
        setSaved(t('پیش‌نویس ذخیره شد', 'Draft saved'));
      } catch {
        setSaved(t('ذخیره پیش‌نویس ناموفق بود', 'Draft could not be saved'));
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [values, draft?.key, draft?.version]);
  function restore(next: FormValues, record = true) {
    if (record) {
      history.current = history.current.slice(0, pos.current + 1);
      history.current.push(structuredClone(next));
      if (history.current.length > Math.max(2, historyLimit))
        history.current.shift();
      pos.current = history.current.length - 1;
    }
    replay.current = true;
    form.reset(next, { keepDefaultValues: true });
    replay.current = false;
    setHistoryVersion((v) => v + 1);
  }
  function moveHistory(delta: number) {
    const next = pos.current + delta;
    if (next < 0 || next >= history.current.length) return;
    pos.current = next;
    restore(history.current[next]!, false);
  }
  const current = steps[Math.min(step, Math.max(0, steps.length - 1))];
  const visible = (f: FieldSpec) => !f.visible || f.visible(values);
  function checkTemporal(fields: FieldSpec[], data: FormValues) {
    function invalidValue(f: FieldSpec, scope: FormValues): boolean {
      if (f.visible && !f.visible(scope)) return false;
      const dynamic = f.resolve?.(scope);
      if (dynamic?.error) return true;
      const value = dynamic?.computed ? dynamic.value : getPath(scope, f.name);
      if (f.type === 'repeater')
        return (
          !Array.isArray(value) ||
          value.length < (f.minItems ?? 0) ||
          (f.maxItems !== undefined && value.length > f.maxItems) ||
          value.some(
            (row) =>
              !row ||
              typeof row !== 'object' ||
              Array.isArray(row) ||
              (f.children ?? []).some((child) =>
                invalidValue(child, row as FormValues),
              ),
          )
        );
      if (
        (f.type === 'time' ||
          f.type === 'month' ||
          f.type === 'datetime-local') &&
        !validTemporalValue(f.type, value)
      )
        return true;
      if (value == null || value === '') return false; // Requiredness is owned by the supplied Zod schema.
      if (scheduleFieldKinds.includes(f.type as ScheduleFieldKind))
        return (
          normalizeScheduleField(f.type as ScheduleFieldKind, value, f) ===
          undefined
        );
      if (f.type === 'locale-code')
        return (
          typeof value !== 'string' ||
          !normalizeLocale(value) ||
          !f.codes?.some((code) => normalizeLocale(code) === value)
        );
      if (f.type === 'font')
        return (
          typeof value !== 'string' ||
          !value.trim() ||
          /[\x00-\x1f\x7f]/.test(value)
        );
      if (f.type === 'icon')
        return (
          typeof value !== 'string' ||
          !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) ||
          (!!f.codes && !f.codes.includes(value))
        );
      if (f.type === 'password' && f.passwordPolicy)
        return (
          typeof value !== 'string' ||
          !Object.values(passwordChecks(value, f.passwordPolicy)).every(Boolean)
        );
      if (f.type === 'otp')
        return (
          typeof value !== 'string' ||
          !/^\d+$/.test(value) ||
          value.length !== (f.length ?? 6)
        );
      if (f.type === 'expression') {
        if (typeof value !== 'string') return true;
        try {
          formExpressionValue(
            value,
            f.expressionContext?.(scope) ?? scope,
            f.expressionVariables,
            f.expressionFunctions,
          );
          return false;
        } catch {
          return true;
        }
      }
      if (f.type === 'formula')
        return typeof value !== 'string' || !validFormulaSyntax(value);
      if (f.type === 'location') {
        const v = value as GeoLocation;
        return (
          typeof v.country !== 'string' ||
          typeof v.state !== 'string' ||
          typeof v.city !== 'string' ||
          (!!(v.state || v.city) && !v.country)
        );
      }
      if (f.type === 'phone')
        return (
          typeof value !== 'string' || !normalizePhone(value, f.defaultCountry)
        );
      if (f.type === 'structured') return !isJSON(value);
      if (f.type === 'gradient') return !validGradient(value);
      if (f.type === 'color')
        return typeof value !== 'string' || !parseHex(value);
      if (f.type === 'money') return !normalizeMoney(value);
      if (f.type === 'measurement')
        return !validQuantity(value, f.units ?? measurementUnits);
      if (f.type === 'masked')
        return (
          typeof value !== 'string' || !formatMask(value, f.mask ?? '').complete
        );
      if (f.type === 'time-range')
        return !validTimeRange(value, f.allowOvernight);
      if (
        f.type === 'week-period' ||
        f.type === 'month-period' ||
        f.type === 'quarter-period' ||
        f.type === 'year-period'
      ) {
        if (!validPeriod(value)) return true;
        const expected = periodFor(
          value.start,
          f.type.split('-')[0] as 'week' | 'month' | 'quarter' | 'year',
          f.calendar ?? (fa ? 'persian' : 'gregory'),
          fa ? 6 : 1,
        );
        return (
          !expected ||
          expected.start !== value.start ||
          expected.end !== value.end
        );
      }
      if (f.type === 'cidr')
        return typeof value !== 'string' || !parseCIDR(value);
      if (f.type === 'ip-range') return !parseIPRange(value);
      if (f.type === 'matrix')
        return (
          !(Array.isArray(value) && !value.length && !f.required) &&
          !matrixValue(value, f.matrixRows, f.matrixColumns)
        );
      if (f.type === 'vector')
        return (
          !(Array.isArray(value) && !value.length && !f.required) &&
          !vectorValue(value, f.matrixColumns)
        );
      if (f.type === 'fraction' || f.type === 'ratio')
        return !rationalValue(value);
      if (f.type === 'dimension')
        return !dimensionsValue(value, f.threeDimensional);
      if (f.type === 'email')
        return typeof value !== 'string' || !normalizeEmail(value);
      if (f.type === 'url')
        return typeof value !== 'string' || !normalizeWebURL(value);
      if (f.type === 'transfer') {
        const options =
          dynamic?.options ??
          (typeof f.options === 'function'
            ? f.options(scope)
            : (f.options ?? []));
        return (
          !Array.isArray(value) ||
          new Set(value).size !== value.length ||
          value.some(
            (id) => !options.some((o) => o.value === id && !o.disabled),
          ) ||
          value.length < (dynamic?.min ?? f.min ?? 0) ||
          value.length > (dynamic?.max ?? f.max ?? Infinity)
        );
      }
      if (f.type === 'ip')
        return typeof value !== 'string' || !normalizeIP(value);
      if (f.type === 'mac')
        return typeof value !== 'string' || !normalizeMAC(value);
      if (f.type === 'json')
        return typeof value !== 'string' || !parseJSON(value).ok;
      if (f.type === 'coordinates') return !validCoordinates(value);
      if (f.type === 'duration')
        return (
          typeof value !== 'number' ||
          !Number.isFinite(value) ||
          value < (f.min ?? 0) ||
          (f.max !== undefined && value > f.max)
        );
      if (f.type === 'rating')
        return (
          typeof value !== 'number' ||
          !Number.isInteger(value) ||
          value < 1 ||
          value > (f.max ?? 5)
        );
      return false;
    }
    const bad = fields.find((f) => invalidValue(f, data));
    if (!bad) return true;
    form.setError(bad.name, {
      type: 'custom',
      message: t(
        'مقدار واردشده کامل یا معتبر نیست.',
        'Enter a complete, valid value.',
      ),
    });
    const at = steps.findIndex((s) =>
      s.fields.some((f) => f.name === bad.name),
    );
    if (at >= 0) setStep(at);
    setFocusField(bad.name);
    return false;
  }
  async function checkIconValues(fields: FieldSpec[], data: FormValues) {
    const icons: { field: FieldSpec; value: string }[] = [];
    function collect(specs: FieldSpec[], scope: FormValues, outer?: FieldSpec) {
      for (const f of specs) {
        if (f.visible && !f.visible(scope)) continue;
        const dynamic = f.resolve?.(scope),
          value = dynamic?.computed ? dynamic.value : getPath(scope, f.name);
        if (f.type === 'icon' && typeof value === 'string' && value)
          icons.push({ field: outer ?? f, value });
        if (f.type === 'repeater' && Array.isArray(value))
          for (const row of value)
            if (row && typeof row === 'object' && !Array.isArray(row))
              collect(f.children ?? [], row as FormValues, outer ?? f);
      }
    }
    collect(fields, data);
    if (!icons.length) return true;
    let names: Set<string>;
    try {
      names = new Set(await availableIconNames());
    } catch {
      setFailure(
        t(
          'فهرست آیکون‌ها بارگذاری نشد. دوباره تلاش کنید.',
          'The icon catalog could not be loaded. Try again.',
        ),
      );
      return false;
    }
    const invalid = icons.find((entry) => !names.has(entry.value));
    if (!invalid) return true;
    form.setError(invalid.field.name, {
      type: 'custom',
      message: t(
        'آیکون انتخاب‌شده وجود ندارد.',
        'The selected icon does not exist.',
      ),
    });
    const at = steps.findIndex((s) =>
      s.fields.some((f) => f.name === invalid.field.name),
    );
    if (at >= 0) setStep(at);
    setFocusField(invalid.field.name);
    return false;
  }
  async function advance() {
    if (!current) return;
    const valid = await form.trigger(
      current.fields.filter(visible).map((f) => f.name),
      { shouldFocus: true },
    );
    if (
      valid &&
      checkTemporal(current.fields, form.getValues()) &&
      (await checkIconValues(current.fields, form.getValues()))
    )
      setStep((s) => Math.min(s + 1, steps.length - 1));
    else {
      const bad = current.fields.find(
        (f) => visible(f) && form.getFieldState(f.name).invalid,
      );
      if (bad) setFocusField(bad.name);
    }
  }
  const submit = form.handleSubmit(
    async (data) => {
      setFailure('');
      if (
        !checkTemporal(fields, form.getValues()) ||
        !(await checkIconValues(fields, form.getValues()))
      )
        return;
      try {
        await onSubmit(data);
        replay.current = true;
        form.reset(data);
        replay.current = false;
        history.current = [structuredClone(data)];
        pos.current = 0;
        setHistoryVersion((v) => v + 1);
        setSaved(t('ذخیره شد', 'Saved'));
      } catch (e) {
        setFailure(String(e));
      }
    },
    (errors) => {
      const at = steps.findIndex((s) =>
        s.fields.some((f) => getPath(errors, f.name)),
      );
      if (at >= 0) {
        setStep(at);
        const bad = steps[at]?.fields.find(
          (f) => visible(f) && getPath(errors, f.name),
        );
        if (bad) setFocusField(bad.name);
      }
      setFailure(t('خطاهای فرم را بررسی کنید.', 'Review the form errors.'));
    },
  );
  if (!current) return null;
  return (
    <form
      className="tpl-form"
      noValidate
      dir={/^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr'}
      onSubmit={(e) => {
        if (readOnly) {
          e.preventDefault();
          if (step < steps.length - 1) setStep((s) => s + 1);
          return;
        }
        if (step < steps.length - 1) {
          e.preventDefault();
          void advance();
        } else void submit(e);
      }}
      data-history={historyVersion}
    >
      <div className="tpl-form-top">
        <div className="tpl-row">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={readOnly || pos.current === 0}
            onClick={() => moveHistory(-1)}
          >
            {t('واگرد', 'Undo')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={readOnly || pos.current >= history.current.length - 1}
            onClick={() => moveHistory(1)}
          >
            {t('از نو', 'Redo')}
          </Button>
          {!readOnly && presets?.length ? (
            <SelectField
              label={t('پیش‌تنظیم', 'Preset')}
              dir={/^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr'}
              value=""
              onChange={(v) => {
                const p = presets.find((p) => p.id === v);
                if (p) restore(p.values);
              }}
              placeholder={t('پیش‌تنظیم', 'Preset')}
              options={presets.map((p) => ({ value: p.id, label: p.label }))}
            />
          ) : null}
        </div>
        <small role="status">
          {saved || (dirty ? t('تغییرات ذخیره نشده', 'Unsaved changes') : '')}
        </small>
      </div>
      {steps.length > 1 && (
        <ol className="tpl-steps">
          {steps.map((s, i) => (
            <li key={s.id} data-active={step === i} data-complete={step > i}>
              <ActionButton
                type="button"
                aria-current={step === i ? 'step' : undefined}
                disabled={i > step}
                onClick={() => setStep(i)}
              >
                <span>{i + 1}</span>
                {s.title}
              </ActionButton>
            </li>
          ))}
        </ol>
      )}
      <div className="tpl-form-grid">
        {current.fields.filter(visible).map((spec) => {
          const id = `${baseId}-${spec.name}`;
          return (
            <div className={spec.wide ? 'tpl-wide' : undefined} key={spec.name}>
              <Controller
                name={spec.name}
                control={form.control}
                render={({ field, fieldState }) => (
                  <FieldFrame
                    id={id}
                    label={spec.label}
                    required={spec.resolve?.(values).required ?? spec.required}
                    description={spec.description}
                    error={
                      fieldState.error
                        ? fa && fieldState.error.type !== 'custom'
                          ? fieldState.error.type === 'too_small' &&
                            spec.required
                            ? t(
                                'این فیلد الزامی است یا مقدار آن کافی نیست.',
                                'Required or too small.',
                              )
                            : t('مقدار واردشده معتبر نیست.', 'Invalid value.')
                          : fieldState.error.message
                        : spec.resolve?.(values).error
                    }
                  >
                    <div onBlur={field.onBlur}>
                      <FieldControl
                        id={id}
                        spec={spec}
                        value={field.value}
                        change={field.onChange}
                        disabled={
                          readOnly ||
                          form.formState.isSubmitting ||
                          (typeof spec.disabled === 'function'
                            ? spec.disabled(values)
                            : !!spec.disabled)
                        }
                        locale={locale}
                        values={values}
                        invalid={fieldState.invalid}
                        errors={fieldState.error}
                      />
                    </div>
                  </FieldFrame>
                )}
              />
            </div>
          );
        })}
      </div>
      {failure && (
        <div className="tpl-error" role="alert">
          {failure}
        </div>
      )}
      <footer className="tpl-form-actions">
        <Button
          type="button"
          variant="ghost"
          disabled={readOnly}
          onClick={() => {
            restore(defaultValues);
            setStep(0);
            setFailure('');
          }}
        >
          {t('بازنشانی', 'Reset')}
        </Button>
        <div className="tpl-row">
          {step > 0 && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep((s) => s - 1)}
            >
              {t('قبلی', 'Back')}
            </Button>
          )}
          <Button
            type="submit"
            disabled={
              form.formState.isSubmitting ||
              (readOnly && step === steps.length - 1)
            }
          >
            {form.formState.isSubmitting
              ? t('در حال ذخیره…', 'Saving…')
              : step < steps.length - 1
                ? t('ادامه', 'Continue')
                : (submitLabel ?? t('ذخیره', 'Save'))}
          </Button>
        </div>
      </footer>
    </form>
  );
}
