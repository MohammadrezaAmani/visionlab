import { SearchSelect } from './SearchSelect';
import { DateConstraintsEditor } from './ScheduleInputs';
import { scheduleFieldKinds, type ScheduleFieldKind } from './schedule-model';
import { RuleEditor } from './RuleEditor';
import { CalendarPicker } from './CalendarPicker';
import { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Textarea } from '../ui/Textarea';
import { Checkbox } from '../ui/checkbox';
import { SelectField } from '../ui/SelectField';
import { useConfirm } from '../ui/ConfirmProvider';
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from '@/template/shadcn/collapsible';
import { SchemaForm, type FormValues } from './SchemaForm';
import { compileFormDefinition } from './compile-definition';
import {
  builderTypes,
  decodeDefinition,
  expressionVariableType,
  numericTypes,
  optionTypes,
  arrayTypes,
  isScalarType,
  textLengthTypes,
  type BuilderField,
  type BuilderStep,
  type BuilderType,
  type FormDefinition,
  type Scalar,
} from './form-definition';
import { parseDecimal } from './model';
import './form-builder.css';
type T = (fa: string, en: string) => string;
function typeLabels(t: T): Record<BuilderType, string> {
  return {
    autocomplete: t('ورود آزاد با پیشنهاد', 'Autocomplete'),
    'locale-code': t('زبان و منطقه', 'Locale'),
    font: t('فونت', 'Font'),
    icon: t('آیکون', 'Icon'),
    'zoned-datetime': t('تاریخ و ساعت با منطقه زمانی', 'Zoned date and time'),
    'zoned-range': t('بازه تاریخ و ساعت', 'Zoned date/time range'),
    recurrence: t('قواعد تکرار', 'Recurrence'),
    cidr: t('پیشوند شبکه', 'CIDR'),
    'ip-range': t('محدوده IP', 'IP range'),
    matrix: t('ماتریس', 'Matrix'),
    vector: t('بردار', 'Vector'),
    fraction: t('کسر', 'Fraction'),
    ratio: t('نسبت', 'Ratio'),
    dimension: t('ابعاد', 'Dimensions'),
    transfer: t('انتقال گزینه‌ها', 'Transfer list'),
    clipboard: t('کلیپ‌بورد', 'Clipboard'),
    text: t('متن کوتاه', 'Text'),
    textarea: t('متن بلند', 'Long text'),
    email: t('ایمیل', 'Email'),
    url: t('نشانی وب', 'URL'),
    number: t('عدد', 'Number'),
    integer: t('عدد صحیح', 'Integer'),
    checkbox: t('چک‌باکس', 'Checkbox'),
    switch: t('کلید', 'Switch'),
    select: t('انتخاب', 'Select'),
    'multi-select': t('انتخاب چندتایی', 'Multi-select'),
    radio: t('گزینه تکی', 'Radio'),
    date: t('تاریخ', 'Date'),
    time: t('زمان', 'Time'),
    repeater: t('گروه تکرارشونده', 'Repeater'),
    tel: t('تلفن ساده', 'Telephone'),
    password: t('رمز عبور', 'Password'),
    ip: 'IP',
    mac: 'MAC',
    json: 'JSON',
    code: t('کد', 'Code'),
    query: 'SQL',
    expression: t('عبارت', 'Expression'),
    formula: t('فرمول', 'Formula'),
    'rich-text': t('متن غنی', 'Rich text'),
    phone: t('شماره تلفن', 'Phone'),
    country: t('کشور', 'Country'),
    location: t('موقعیت جغرافیایی', 'Location'),
    coordinates: t('مختصات', 'Coordinates'),
    duration: t('مدت زمان', 'Duration'),
    rating: t('امتیاز', 'Rating'),
    currency: t('عدد پولی', 'Currency number'),
    percent: t('درصد', 'Percent'),
    scientific: t('عدد علمی', 'Scientific'),
    slider: t('لغزنده', 'Slider'),
    range: t('بازه عددی', 'Range'),
    money: t('مبلغ و ارز', 'Money'),
    measurement: t('اندازه و واحد', 'Measurement'),
    masked: t('ورودی الگو', 'Masked'),
    'datetime-local': t('تاریخ و زمان', 'Date and time'),
    month: t('ماه', 'Month'),
    'date-range': t('بازه تاریخ', 'Date range'),
    'multi-date': t('چند تاریخ', 'Multiple dates'),
    'week-period': t('هفته', 'Week period'),
    'month-period': t('دوره ماه', 'Month period'),
    'quarter-period': t('فصل', 'Quarter'),
    'year-period': t('سال', 'Year'),
    'time-range': t('بازه زمان', 'Time range'),
    color: t('رنگ', 'Color'),
    gradient: t('گرادیان', 'Gradient'),
    structured: t('ساختار داده', 'Structured data'),
    timezone: t('منطقه زمانی', 'Time zone'),
    region: t('منطقه', 'Region'),
    language: t('زبان', 'Language'),
    'currency-code': t('کد ارز', 'Currency code'),
    tags: t('برچسب‌ها', 'Tags'),
    'checkbox-group': t('گروه چک‌باکس', 'Checkbox group'),
    'tree-select': t('انتخاب درختی', 'Tree select'),
    cascade: t('انتخاب آبشاری', 'Cascade'),
    otp: t('رمز یک‌بار مصرف', 'OTP'),
    'key-value': t('کلید و مقدار', 'Key/value'),
    files: t('فایل', 'Files'),
    directory: t('پوشه', 'Directory'),
    camera: t('دوربین', 'Camera'),
    microphone: t('میکروفون', 'Microphone'),
    screen: t('ضبط صفحه', 'Screen recording'),
  };
}
function newField(existing: readonly BuilderField[], t: T): BuilderField {
  let n = 1;
  while (existing.some((f) => f.name === `field_${n}`)) n++;
  return {
    id: crypto.randomUUID(),
    name: `field_${n}`,
    label: `${t('فیلد', 'Field')} ${n}`,
    type: 'text',
  };
}
function newDefinition(t: T): FormDefinition {
  return {
    version: 1,
    title: t('فرم جدید', 'New form'),
    steps: [
      {
        id: crypto.randomUUID(),
        title: t('مرحله اول', 'First step'),
        fields: [newField([], t)],
      },
    ],
  };
}
function moved<TItem>(items: TItem[], index: number, delta: number) {
  const target = index + delta;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}
function scalarType(type: BuilderType) {
  return numericTypes.includes(type)
    ? 'number'
    : ['checkbox', 'switch'].includes(type)
      ? 'boolean'
      : 'string';
}
function ScalarInput({
  type,
  value,
  onChange,
  label,
  options,
  dir,
  t,
}: {
  type: BuilderType;
  value: Scalar | undefined;
  onChange: (v: Scalar | undefined) => void;
  label: string;
  options?: BuilderField['options'];
  dir: 'rtl' | 'ltr';
  t: T;
}) {
  if (type === 'checkbox' || type === 'switch')
    return (
      <SelectField
        dir={dir}
        label={label}
        value={value === undefined ? '' : String(value)}
        options={[
          { value: '', label: t('بدون مقدار', 'Unset') },
          { value: 'true', label: t('فعال', 'True') },
          { value: 'false', label: t('غیرفعال', 'False') },
        ]}
        onChange={(v) => onChange(v === '' ? undefined : v === 'true')}
      />
    );
  if (type === 'select' || type === 'radio')
    return (
      <SelectField
        dir={dir}
        label={label}
        value={typeof value === 'string' ? value : ''}
        options={[
          { value: '', label: t('بدون مقدار', 'Unset') },
          ...(options ?? []),
        ]}
        onChange={(v) => onChange(v || undefined)}
      />
    );
  if (scalarType(type) === 'number')
    return (
      <BoundsInput
        value={typeof value === 'number' ? value : undefined}
        onChange={onChange}
        label={label}
      />
    );
  return (
    <Input
      aria-label={label}
      dir={scalarType(type) === 'number' ? 'ltr' : undefined}
      inputMode={scalarType(type) === 'number' ? 'decimal' : undefined}
      value={value === undefined ? '' : String(value)}
      onChange={(e) =>
        onChange(
          scalarType(type) === 'number'
            ? parseDecimal(e.target.value)
            : e.target.value,
        )
      }
    />
  );
}
function BoundsInput({
  value,
  onChange,
  label,
}: {
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  label: string;
}) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  return (
    <Input
      aria-label={label}
      placeholder={label}
      inputMode="decimal"
      dir="ltr"
      value={text}
      aria-invalid={!!text && parseDecimal(text) === undefined}
      onChange={(e) => {
        const raw = e.target.value;
        setText(raw);
        if (!raw.trim()) onChange(undefined);
        else onChange(parseDecimal(raw) ?? Number.NaN);
      }}
    />
  );
}
function TreeOptionsEditor({
  value,
  onChange,
}: {
  value: NonNullable<BuilderField['treeOptions']>;
  onChange: (v: NonNullable<BuilderField['treeOptions']>) => void;
}) {
  const [raw, setRaw] = useState(() => JSON.stringify(value, null, 2));
  const [invalid, setInvalid] = useState(false);
  return (
    <Textarea
      dir="ltr"
      rows={5}
      aria-invalid={invalid}
      value={raw}
      onChange={(e) => {
        setRaw(e.target.value);
        try {
          const parsed = JSON.parse(e.target.value);
          if (!Array.isArray(parsed)) throw new Error();
          onChange(parsed);
          setInvalid(false);
        } catch {
          setInvalid(true);
          onChange([]);
        }
      }}
    />
  );
}
function FieldEditor({
  field,
  scope,
  onChange,
  onDelete,
  onMove,
  index,
  count,
  dir,
  t,
  locale,
}: {
  field: BuilderField;
  scope: BuilderField[];
  onChange: (v: BuilderField) => void;
  onDelete: () => void;
  onMove: (delta: number) => void;
  index: number;
  count: number;
  locale: string;
  dir: 'rtl' | 'ltr';
  t: T;
}) {
  const [open, setOpen] = useState(false);
  const types = typeLabels(t),
    patch = (changes: Partial<BuilderField>) =>
      onChange({ ...field, ...changes });
  const optionsType = optionTypes.includes(field.type),
    bounded =
      numericTypes.includes(field.type) ||
      textLengthTypes.includes(field.type) ||
      arrayTypes.includes(field.type),
    conditionTarget = scope.find((f) => f.name === field.visibleWhen?.field);
  function changeType(type: BuilderType) {
    onChange({
      ...field,
      type,
      expressionVariables: undefined,
      dateConstraints: undefined,
      matrixRows: undefined,
      matrixColumns: undefined,
      threeDimensional: undefined,
      rules: undefined,
      passwordPolicy: undefined,
      showPasswordStrength: undefined,
      showPasswordGenerator: undefined,
      defaultValue: undefined,
      min: undefined,
      max: undefined,
      options: optionTypes.includes(type)
        ? [{ value: 'option_1', label: t('گزینه اول', 'First option') }]
        : undefined,
      children: type === 'repeater' ? [newField([], t)] : undefined,
      mask: type === 'masked' ? 'AA-####' : undefined,
      treeOptions:
        type === 'tree-select' || type === 'cascade'
          ? [{ id: 'option_1', label: t('گزینه اول', 'First option') }]
          : undefined,
      codes: ['region', 'language', 'currency-code', 'locale-code'].includes(
        type,
      )
        ? [
            type === 'region'
              ? 'IR'
              : type === 'language'
                ? 'fa'
                : type === 'locale-code'
                  ? 'fa-IR'
                  : 'USD',
          ]
        : undefined,
    });
  }
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="builder-field">
      <header>
        <CollapsibleTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="builder-field-title"
            aria-expanded={open}
          >
            <span>{field.label || t('بدون عنوان', 'Untitled')}</span>
            <small>
              {types[field.type]} · <bdi>{field.name}</bdi>
            </small>
          </Button>
        </CollapsibleTrigger>
        <div className="builder-actions">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            disabled={index === 0}
            aria-label={t('انتقال به بالا', 'Move earlier')}
            onClick={() => onMove(-1)}
          >
            <ArrowUp size={15} />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            disabled={index === count - 1}
            aria-label={t('انتقال به پایین', 'Move later')}
            onClick={() => onMove(1)}
          >
            <ArrowDown size={15} />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={t('حذف فیلد', 'Delete field')}
            onClick={onDelete}
          >
            <Trash2 size={15} />
          </Button>
        </div>
      </header>
      <CollapsibleContent className="builder-field-body">
        {field.type === 'expression' && (
          <label>
            {t('متغیرهای مجاز عبارت', 'Allowed expression variables')}
            <SearchSelect
              locale={locale}
              multiple
              value={field.expressionVariables ?? []}
              options={scope
                .filter(
                  (f) => f.id !== field.id && expressionVariableType(f.type),
                )
                .map((f) => ({
                  value: f.name,
                  label: `${f.label} (${f.name})`,
                }))}
              onChange={(expressionVariables) => patch({ expressionVariables })}
            />
          </label>
        )}
        {(field.type === 'matrix' || field.type === 'vector') && (
          <div className="tpl-two">
            {field.type === 'matrix' && (
              <label>
                {t('تعداد ردیف ثابت (اختیاری)', 'Fixed rows (optional)')}
                <BoundsInput
                  label={t('ردیف', 'Rows')}
                  value={field.matrixRows}
                  onChange={(matrixRows) => patch({ matrixRows })}
                />
              </label>
            )}
            <label>
              {t('تعداد ستون ثابت (اختیاری)', 'Fixed columns (optional)')}
              <BoundsInput
                label={t('ستون', 'Columns')}
                value={field.matrixColumns}
                onChange={(matrixColumns) => patch({ matrixColumns })}
              />
            </label>
          </div>
        )}
        {field.type === 'dimension' && (
          <label className="tpl-switch-row">
            <Checkbox
              checked={!!field.threeDimensional}
              onCheckedChange={(v) => patch({ threeDimensional: v === true })}
            />
            {t('سه‌بعدی', 'Three-dimensional')}
          </label>
        )}
        <div className="builder-grid">
          <label>
            {t('عنوان فیلد', 'Label')}
            <Input
              value={field.label}
              onChange={(e) => patch({ label: e.target.value })}
            />
          </label>
          <label>
            {t('کلید داده', 'Data key')}
            <Input
              dir="ltr"
              value={field.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </label>
          <label>
            {t('نوع فیلد', 'Field type')}
            <SelectField
              dir={dir}
              label={t('نوع فیلد', 'Field type')}
              value={field.type}
              options={builderTypes.map((value) => ({
                value,
                label: types[value],
              }))}
              onChange={(v) => changeType(v as BuilderType)}
            />
          </label>
          <div className="builder-flags">
            <label>
              <Checkbox
                checked={!!field.required}
                onCheckedChange={(v) => patch({ required: v === true })}
              />
              {t('الزامی', 'Required')}
            </label>
            <label>
              <Checkbox
                checked={!!field.readOnly}
                onCheckedChange={(v) => patch({ readOnly: v === true })}
              />
              {t('فقط خواندنی', 'Read only')}
            </label>
          </div>
        </div>
        <label>
          {t('توضیحات', 'Description')}
          <Textarea
            rows={2}
            value={field.description ?? ''}
            onChange={(e) => patch({ description: e.target.value })}
          />
        </label>
        {bounded && (
          <div className="builder-grid">
            <label>
              {t('حداقل', 'Minimum')}
              <BoundsInput
                key={`${field.id}-${field.type}-min`}
                value={field.min}
                onChange={(min) => patch({ min })}
                label={t('حداقل', 'Minimum')}
              />
            </label>
            <label>
              {t('حداکثر', 'Maximum')}
              <BoundsInput
                key={`${field.id}-${field.type}-max`}
                value={field.max}
                onChange={(max) => patch({ max })}
                label={t('حداکثر', 'Maximum')}
              />
            </label>
          </div>
        )}
        {field.type === 'masked' && (
          <label>
            {t('الگو (# عدد، A حرف)', 'Mask (# digit, A letter)')}
            <Input
              dir="ltr"
              value={field.mask ?? ''}
              onChange={(e) => patch({ mask: e.target.value })}
            />
          </label>
        )}
        {field.type === 'password' && (
          <div className="builder-grid">
            <label>
              <Checkbox
                checked={!!field.passwordPolicy}
                onCheckedChange={(v) =>
                  patch({
                    passwordPolicy:
                      v === true
                        ? {
                            minLength: 12,
                            requireLower: true,
                            requireUpper: true,
                            requireDigit: true,
                            requireSymbol: true,
                          }
                        : undefined,
                  })
                }
              />
              {t('الزام قواعد رمز', 'Enforce password policy')}
            </label>
            <label>
              <Checkbox
                checked={field.showPasswordStrength !== false}
                onCheckedChange={(v) =>
                  patch({ showPasswordStrength: v === true })
                }
              />
              {t('نمایش معیارهای رمز', 'Show password checks')}
            </label>
            <label>
              <Checkbox
                checked={!!field.showPasswordGenerator}
                onCheckedChange={(v) =>
                  patch({ showPasswordGenerator: v === true })
                }
              />
              {t('ساخت رمز', 'Password generator')}
            </label>
            {field.passwordPolicy && (
              <>
                <label>
                  {t('حداقل طول رمز', 'Minimum password length')}
                  <BoundsInput
                    value={field.passwordPolicy.minLength}
                    label={t('حداقل طول', 'Minimum length')}
                    onChange={(minLength) =>
                      patch({
                        passwordPolicy: { ...field.passwordPolicy, minLength },
                      })
                    }
                  />
                </label>
                <label>
                  {t('حداکثر طول رمز', 'Maximum password length')}
                  <BoundsInput
                    value={field.passwordPolicy.maxLength}
                    label={t('حداکثر طول', 'Maximum length')}
                    onChange={(maxLength) =>
                      patch({
                        passwordPolicy: { ...field.passwordPolicy, maxLength },
                      })
                    }
                  />
                </label>
                {(
                  [
                    { key: 'requireLower', label: t('حرف کوچک', 'Lowercase') },
                    { key: 'requireUpper', label: t('حرف بزرگ', 'Uppercase') },
                    { key: 'requireDigit', label: t('عدد', 'Digit') },
                    { key: 'requireSymbol', label: t('نماد', 'Symbol') },
                  ] as const
                ).map((item) => (
                  <label key={item.key}>
                    <Checkbox
                      checked={!!field.passwordPolicy?.[item.key]}
                      onCheckedChange={(v) =>
                        patch({
                          passwordPolicy: {
                            ...field.passwordPolicy,
                            [item.key]: v === true,
                          },
                        })
                      }
                    />
                    {item.label}
                  </label>
                ))}
              </>
            )}
          </div>
        )}
        {field.type === 'otp' && (
          <label>
            {t('تعداد ارقام', 'Code length')}
            <BoundsInput
              value={field.length}
              onChange={(length) => patch({ length })}
              label={t('تعداد ارقام', 'Code length')}
            />
          </label>
        )}
        {[
          'zoned-datetime',
          'zoned-range',
          'recurrence',
          'datetime-local',
          'date',
          'date-range',
          'multi-date',
          'week-period',
          'month-period',
          'quarter-period',
          'year-period',
        ].includes(field.type) && (
          <label>
            {t('تقویم', 'Calendar')}
            <SelectField
              dir={dir}
              label={t('تقویم', 'Calendar')}
              value={field.calendar ?? 'gregory'}
              options={[
                { value: 'gregory', label: t('میلادی', 'Gregorian') },
                { value: 'persian', label: t('شمسی', 'Persian') },
                {
                  value: 'islamic-civil',
                  label: t('قمری حسابی', 'Islamic civil'),
                },
              ]}
              onChange={(v) =>
                patch({ calendar: v as BuilderField['calendar'] })
              }
            />
          </label>
        )}
        {field.type === 'time-range' && (
          <label>
            <Checkbox
              checked={!!field.allowOvernight}
              onCheckedChange={(v) => patch({ allowOvernight: v === true })}
            />
            {t('عبور از نیمه‌شب', 'Allow overnight')}
          </label>
        )}
        {(field.type === 'font' || field.type === 'icon') && (
          <label>
            {field.type === 'font'
              ? t(
                  'فونت‌های پیشنهادی اضافی (با ویرگول)',
                  'Additional font families (comma-separated)',
                )
              : t('آیکون‌های مجاز (خالی: همه)', 'Allowed icons (empty: all)')}
            <Input
              dir="ltr"
              value={(field.codes ?? []).join(',')}
              onChange={(e) =>
                patch({
                  codes: e.target.value
                    ? e.target.value.split(',').map((v) => v.trim())
                    : undefined,
                })
              }
            />
          </label>
        )}
        {['region', 'language', 'currency-code', 'locale-code'].includes(
          field.type,
        ) && (
          <label>
            {t('کدها (جداشده با ویرگول)', 'Codes (comma-separated)')}
            <Input
              dir="ltr"
              value={(field.codes ?? []).join(',')}
              onChange={(e) =>
                patch({ codes: e.target.value.split(',').map((v) => v.trim()) })
              }
            />
          </label>
        )}
        {['tree-select', 'cascade'].includes(field.type) && (
          <label>
            {t('ساختار گزینه‌ها (JSON)', 'Tree options (JSON)')}
            <TreeOptionsEditor
              value={field.treeOptions ?? []}
              onChange={(treeOptions) => patch({ treeOptions })}
            />
          </label>
        )}
        {[
          'files',
          'directory',
          'camera',
          'microphone',
          'screen',
          'tree-select',
        ].includes(field.type) && (
          <div className="builder-grid">
            {field.type !== 'screen' && field.type !== 'directory' && (
              <label>
                <Checkbox
                  checked={!!field.multiple}
                  onCheckedChange={(v) => patch({ multiple: v === true })}
                />
                {t('چند انتخاب', 'Multiple')}
              </label>
            )}
            {field.type !== 'tree-select' && (
              <>
                <label>
                  {t('نوع فایل مجاز', 'Accepted file types')}
                  <Input
                    dir="ltr"
                    value={field.accept ?? ''}
                    onChange={(e) =>
                      patch({ accept: e.target.value || undefined })
                    }
                  />
                </label>
                <label>
                  {t('حداکثر حجم (بایت)', 'Max bytes')}
                  <BoundsInput
                    value={field.maxBytes}
                    onChange={(maxBytes) => patch({ maxBytes })}
                    label={t('حداکثر حجم', 'Max bytes')}
                  />
                </label>
                <label>
                  {t('حداکثر تعداد', 'Max count')}
                  <BoundsInput
                    value={field.maxCount}
                    onChange={(maxCount) => patch({ maxCount })}
                    label={t('حداکثر تعداد', 'Max count')}
                  />
                </label>
                {['camera', 'microphone', 'screen'].includes(field.type) && (
                  <label>
                    {t('حداکثر مدت (ثانیه)', 'Max recording seconds')}
                    <BoundsInput
                      value={field.maxSeconds}
                      onChange={(maxSeconds) => patch({ maxSeconds })}
                      label={t('حداکثر مدت', 'Max seconds')}
                    />
                  </label>
                )}
              </>
            )}
          </div>
        )}
        {optionsType && (
          <section className="builder-options">
            <strong>{t('گزینه‌ها', 'Options')}</strong>
            {(field.options ?? []).map((option, i) => (
              <div key={i} className="builder-option">
                <Input
                  aria-label={t('مقدار گزینه', 'Option value')}
                  dir="ltr"
                  value={option.value}
                  onChange={(e) =>
                    patch({
                      options: field.options!.map((o, j) =>
                        i === j ? { ...o, value: e.target.value } : o,
                      ),
                    })
                  }
                />
                <Input
                  aria-label={t('عنوان گزینه', 'Option label')}
                  value={option.label}
                  onChange={(e) =>
                    patch({
                      options: field.options!.map((o, j) =>
                        i === j ? { ...o, label: e.target.value } : o,
                      ),
                    })
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('حذف گزینه', 'Delete option')}
                  onClick={() =>
                    patch({ options: field.options!.filter((_, j) => j !== i) })
                  }
                >
                  <Trash2 size={15} />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                let n = 1;
                while (field.options?.some((o) => o.value === `option_${n}`))
                  n++;
                patch({
                  options: [
                    ...(field.options ?? []),
                    {
                      value: `option_${n}`,
                      label: `${t('گزینه', 'Option')} ${n}`,
                    },
                  ],
                });
              }}
            >
              <Plus size={15} />
              {t('گزینه جدید', 'Add option')}
            </Button>
          </section>
        )}
        {isScalarType(field.type) &&
          !['password', 'otp'].includes(field.type) && (
            <label>
              {t('مقدار پیش‌فرض', 'Default value')}
              <ScalarInput
                type={field.type}
                value={field.defaultValue}
                options={field.options}
                onChange={(defaultValue) => patch({ defaultValue })}
                label={t('مقدار پیش‌فرض', 'Default value')}
                dir={dir}
                t={t}
              />
            </label>
          )}
        <div className="builder-grid">
          <label>
            {t('نمایش در صورت', 'Show when')}
            <SelectField
              dir={dir}
              label={t('وابستگی نمایش', 'Visibility dependency')}
              value={field.visibleWhen?.field ?? ''}
              options={[
                { value: '', label: t('همیشه', 'Always') },
                ...scope
                  .filter((f) => f.id !== field.id && isScalarType(f.type))
                  .map((f) => ({ value: f.name, label: f.label })),
              ]}
              onChange={(name) => {
                const target = scope.find((f) => f.name === name);
                patch({
                  visibleWhen: target
                    ? {
                        field: name,
                        equals:
                          target.defaultValue ??
                          (scalarType(target.type) === 'number'
                            ? 0
                            : scalarType(target.type) === 'boolean'
                              ? true
                              : ''),
                      }
                    : undefined,
                });
              }}
            />
          </label>
          {conditionTarget && (
            <label>
              {t('برابر با', 'Equals')}
              <ScalarInput
                type={conditionTarget.type}
                options={conditionTarget.options}
                value={field.visibleWhen?.equals}
                onChange={(v) =>
                  patch({
                    visibleWhen: {
                      field: conditionTarget.name,
                      equals:
                        v ??
                        (scalarType(conditionTarget.type) === 'number'
                          ? 0
                          : scalarType(conditionTarget.type) === 'boolean'
                            ? false
                            : ''),
                    },
                  })
                }
                label={t('مقدار شرط', 'Condition value')}
                dir={dir}
                t={t}
              />
            </label>
          )}
        </div>
        {scheduleFieldKinds.includes(field.type as ScheduleFieldKind) && (
          <DateConstraintsEditor
            value={field.dateConstraints ?? {}}
            onChange={(dateConstraints) => patch({ dateConstraints })}
            locale={locale}
            calendar={field.calendar}
          />
        )}
        <div className="builder-grid">
          <label>
            {t('متن راهنما', 'Placeholder')}
            <Input
              value={field.placeholder ?? ''}
              onChange={(e) =>
                patch({ placeholder: e.target.value || undefined })
              }
            />
          </label>
          <label>
            <Checkbox
              checked={!!field.wide}
              onCheckedChange={(v) => patch({ wide: v === true })}
            />
            {t('تمام عرض', 'Full width')}
          </label>
          {numericTypes.includes(field.type) && (
            <>
              <label>
                {t('گام', 'Step')}
                <BoundsInput
                  value={field.step}
                  onChange={(step) => patch({ step })}
                  label={t('گام', 'Step')}
                />
              </label>
              <label>
                {t('واحد', 'Unit')}
                <Input
                  value={field.unit ?? ''}
                  onChange={(e) => patch({ unit: e.target.value || undefined })}
                />
              </label>
            </>
          )}
          {field.type === 'code' && (
            <SelectField
              label={t('زبان کد', 'Code language')}
              value={field.codeLanguage ?? 'text'}
              options={[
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
              ].map((value) => ({ value, label: value }))}
              onChange={(v) =>
                patch({ codeLanguage: v as BuilderField['codeLanguage'] })
              }
            />
          )}
          {field.type === 'money' && (
            <label>
              {t('ارزهای مجاز', 'Allowed currencies')}
              <Input
                dir="ltr"
                value={(field.currencies ?? []).join(',')}
                onChange={(e) =>
                  patch({
                    currencies: e.target.value
                      ? e.target.value.split(',').map((c) => c.trim())
                      : undefined,
                  })
                }
              />
            </label>
          )}
          {scheduleFieldKinds.includes(field.type as ScheduleFieldKind) && (
            <>
              {(['minDate', 'maxDate'] as const).map((key) => (
                <div key={key}>
                  <label>
                    {key === 'minDate'
                      ? t('اولین تاریخ', 'Earliest date')
                      : t('آخرین تاریخ', 'Latest date')}
                  </label>
                  <CalendarPicker
                    locale={locale}
                    calendar={field.calendar}
                    value={field[key] ? [field[key]!] : []}
                    onChange={(v) => patch({ [key]: v[0] })}
                  />
                </div>
              ))}
            </>
          )}
        </div>
        <RuleEditor
          field={field}
          fields={scope.filter((f) => isScalarType(f.type))}
          onChange={(rules) => patch({ rules })}
          t={t}
          locale={locale}
        />
        {field.type === 'repeater' && (
          <section className="builder-nested">
            <strong>{t('فیلدهای هر ردیف', 'Fields in each row')}</strong>
            <FieldList
              fields={field.children ?? []}
              scope={field.children ?? []}
              onChange={(children) => patch({ children })}
              dir={dir}
              t={t}
              locale={locale}
            />
          </section>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}
function FieldList({
  fields,
  scope,
  onChange,
  dir,
  t,
  locale,
}: {
  fields: BuilderField[];
  scope: BuilderField[];
  onChange: (v: BuilderField[]) => void;
  locale: string;
  dir: 'rtl' | 'ltr';
  t: T;
}) {
  return (
    <div className="builder-field-list">
      {fields.map((field, index) => (
        <FieldEditor
          key={field.id}
          field={field}
          scope={scope}
          index={index}
          count={fields.length}
          dir={dir}
          t={t}
          locale={locale}
          onChange={(next) =>
            onChange(fields.map((f) => (f.id === next.id ? next : f)))
          }
          onDelete={() => onChange(fields.filter((f) => f.id !== field.id))}
          onMove={(delta) => onChange(moved(fields, index, delta))}
        />
      ))}
      <Button
        type="button"
        variant="outline"
        onClick={() => onChange([...fields, newField(scope, t)])}
      >
        <Plus size={16} />
        {t('افزودن فیلد', 'Add field')}
      </Button>
    </div>
  );
}
export function FormBuilder({
  locale = 'en',
  persistenceKey,
  onSubmit,
}: {
  locale?: string;
  persistenceKey?: string;
  onSubmit?: (
    values: FormValues,
    definition: FormDefinition,
  ) => void | Promise<void>;
}) {
  const t: T = (fa, en) => (locale.startsWith('fa') ? fa : en),
    dir = /^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr';
  const [initial] = useState(() => {
    try {
      const saved = persistenceKey
        ? localStorage.getItem(persistenceKey)
        : null;
      return {
        definition: saved
          ? decodeDefinition(JSON.parse(saved))
          : newDefinition(t),
        error: '',
      };
    } catch (e) {
      return { definition: newDefinition(t), error: String(e) };
    }
  });
  const [definition, setDefinition] = useState(initial.definition),
    [mode, setMode] = useState<'edit' | 'preview'>('edit'),
    [error, setError] = useState(initial.error),
    [result, setResult] = useState<FormValues | null>(null),
    [saved, setSaved] = useState(false);
  const input = useRef<HTMLInputElement>(null),
    confirm = useConfirm();
  const compiled = useMemo(() => {
    try {
      return { value: compileFormDefinition(definition, locale), error: '' };
    } catch (e) {
      return { value: null, error: String(e) };
    }
  }, [definition, locale]);
  const fields = definition.steps.flatMap((s) => s.fields);
  function update(next: FormDefinition) {
    setDefinition(next);
    setSaved(false);
    setResult(null);
  }
  function stepChange(id: string, next: BuilderStep) {
    update({
      ...definition,
      steps: definition.steps.map((s) => (s.id === id ? next : s)),
    });
  }
  function save() {
    if (!compiled.value || !persistenceKey) return;
    try {
      localStorage.setItem(
        persistenceKey,
        JSON.stringify(compiled.value.definition),
      );
      setSaved(true);
      setError('');
    } catch (e) {
      setError(String(e));
    }
  }
  function exportJSON() {
    if (!compiled.value) return;
    const url = URL.createObjectURL(
        new Blob([JSON.stringify(compiled.value.definition, null, 2)], {
          type: 'application/json',
        }),
      ),
      a = document.createElement('a');
    a.href = url;
    a.download = 'form-definition.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importJSON(file: File) {
    try {
      const next = decodeDefinition(JSON.parse(await file.text()));
      if (
        await confirm({
          title: t('جایگزینی تعریف فرم', 'Replace form definition'),
          description: t(
            'تعریف فعلی با فایل جدید جایگزین شود؟',
            'Replace the current definition with this file?',
          ),
        })
      ) {
        update(next);
        setMode('edit');
        setError('');
      }
    } catch (e) {
      setError(String(e));
    }
  }
  return (
    <section className="form-builder" dir={dir}>
      <header className="builder-header">
        <div>
          <h2>{t('فرم‌ساز', 'Form builder')}</h2>
          <p>
            {t(
              'فیلدها، مراحل و شرط‌های نمایش را طراحی کنید و همان فرم را اجرا و اعتبارسنجی کنید.',
              'Design fields, steps and visibility rules, then run and validate the resulting form.',
            )}
          </p>
        </div>
        <div className="builder-actions">
          <Button
            type="button"
            variant={mode === 'edit' ? 'default' : 'outline'}
            onClick={() => setMode('edit')}
          >
            {t('طراحی', 'Design')}
          </Button>
          <Button
            type="button"
            variant={mode === 'preview' ? 'default' : 'outline'}
            disabled={!compiled.value}
            onClick={() => setMode('preview')}
          >
            <Eye size={16} />
            {t('پیش‌نمایش', 'Preview')}
          </Button>
        </div>
      </header>
      <div className="tpl-row">
        {persistenceKey && (
          <Button
            type="button"
            variant="outline"
            disabled={!compiled.value}
            onClick={save}
          >
            <Save size={16} />
            {t('ذخیره تعریف', 'Save definition')}
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          disabled={!compiled.value}
          onClick={exportJSON}
        >
          <Download size={16} />
          JSON
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => input.current?.click()}
        >
          <Upload size={16} />
          {t('ورود تعریف', 'Import definition')}
        </Button>
        <input
          ref={input}
          hidden
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void importJSON(file);
            e.target.value = '';
          }}
        />
        {saved && <span role="status">{t('ذخیره شد', 'Saved')}</span>}
      </div>
      {error && (
        <div className="tpl-error" role="alert">
          {error}
        </div>
      )}
      {compiled.error && (
        <div className="tpl-error" role="alert">
          {t('تعریف فرم معتبر نیست: ', 'Invalid definition: ')}
          {compiled.error}
        </div>
      )}
      {mode === 'edit' ? (
        <>
          <label>
            {t('عنوان فرم', 'Form title')}
            <Input
              value={definition.title}
              onChange={(e) => update({ ...definition, title: e.target.value })}
            />
          </label>
          {definition.steps.map((step, index) => (
            <section className="builder-step" key={step.id}>
              <header>
                <label>
                  {t('عنوان مرحله', 'Step title')}
                  <Input
                    value={step.title}
                    onChange={(e) =>
                      stepChange(step.id, { ...step, title: e.target.value })
                    }
                  />
                </label>
                <div className="builder-actions">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={t('انتقال مرحله به بالا', 'Move step up')}
                    disabled={index === 0}
                    onClick={() =>
                      update({
                        ...definition,
                        steps: moved(definition.steps, index, -1),
                      })
                    }
                  >
                    <ArrowUp size={16} />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={t('انتقال مرحله به پایین', 'Move step down')}
                    disabled={index === definition.steps.length - 1}
                    onClick={() =>
                      update({
                        ...definition,
                        steps: moved(definition.steps, index, 1),
                      })
                    }
                  >
                    <ArrowDown size={16} />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={t('حذف مرحله', 'Delete step')}
                    disabled={definition.steps.length === 1}
                    onClick={() =>
                      update({
                        ...definition,
                        steps: definition.steps.filter((s) => s.id !== step.id),
                      })
                    }
                  >
                    <Trash2 size={16} />
                  </Button>
                </div>
              </header>
              <FieldList
                fields={step.fields}
                scope={fields}
                onChange={(next) =>
                  stepChange(step.id, { ...step, fields: next })
                }
                dir={dir}
                t={t}
                locale={locale}
              />
            </section>
          ))}
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              update({
                ...definition,
                steps: [
                  ...definition.steps,
                  {
                    id: crypto.randomUUID(),
                    title: `${t('مرحله', 'Step')} ${definition.steps.length + 1}`,
                    fields: [],
                  },
                ],
              })
            }
          >
            <Plus size={16} />
            {t('مرحله جدید', 'Add step')}
          </Button>
        </>
      ) : (
        compiled.value && (
          <div className="builder-preview">
            <h3>{compiled.value.definition.title}</h3>
            <SchemaForm
              key={JSON.stringify(compiled.value.definition)}
              schema={compiled.value.schema}
              steps={compiled.value.steps}
              defaultValues={compiled.value.defaultValues}
              locale={locale}
              submitLabel={t('اعتبارسنجی و ثبت', 'Validate and submit')}
              onSubmit={async (values) => {
                if (onSubmit)
                  await onSubmit(values, compiled.value!.definition);
                setResult(values);
              }}
            />
            {result && (
              <section>
                <h3>{t('داده معتبر خروجی', 'Validated output')}</h3>
                <pre className="ds-form-output" dir="ltr">
                  {JSON.stringify(result, null, 2)}
                </pre>
              </section>
            )}
          </div>
        )
      )}
    </section>
  );
}
