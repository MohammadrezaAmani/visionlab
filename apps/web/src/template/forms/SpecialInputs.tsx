import { useId, useMemo, useState, type ComponentProps } from 'react';
import { Check, Star, ChevronDown } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { CodeInput } from './LazyCodeInput';
import { SelectField } from '../ui/SelectField';
import { NumericInput } from './controls';
import { RadioGroup, RadioGroupItem } from '@/template/shadcn/radio-group';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/template/shadcn/collapsible';
import {
  normalizeIP,
  normalizeMAC,
  validCoordinates,
  durationSeconds,
  durationUnits,
  parseJSON,
  type DurationUnit,
  type Coordinates,
} from './special-model';

type TextProps = Omit<
  ComponentProps<typeof Input>,
  'value' | 'onChange' | 'type'
> & { value: string; onChange: (value: string) => void; locale?: string };
export function AddressInput({
  kind,
  value,
  onChange,
  locale = 'en',
  ...props
}: TextProps & { kind: 'ip' | 'mac' }) {
  const normalize = kind === 'ip' ? normalizeIP : normalizeMAC;
  const valid = !!normalize(value);
  const fa = locale.startsWith('fa');
  return (
    <div className="ds-address">
      <div className="tpl-input-group">
        <Input
          {...props}
          dir="ltr"
          value={value}
          type="text"
          spellCheck={false}
          autoComplete="off"
          placeholder={
            props.placeholder ??
            (kind === 'ip' ? '192.0.2.1 / 2001:db8::1' : '00:11:22:33:44:55')
          }
          aria-invalid={props['aria-invalid'] || (!!value && !valid)}
          onChange={(e) => onChange(e.target.value)}
          onBlur={(e) => {
            const normalized = normalize(e.target.value);
            if (normalized) onChange(normalized);
            props.onBlur?.(e);
          }}
        />
        {valid && (
          <span aria-hidden="true">
            <Check size={15} />
          </span>
        )}
      </div>
      {value && !valid && (
        <small role="status" className="tpl-error">
          {kind === 'ip'
            ? fa
              ? 'نشانی معتبر IPv4 یا IPv6 وارد کنید.'
              : 'Enter a valid IPv4 or IPv6 address.'
            : fa
              ? 'نشانی MAC شش‌بایتی معتبر وارد کنید.'
              : 'Enter a valid six-byte MAC address.'}
        </small>
      )}
    </div>
  );
}
export function IPInput(props: TextProps) {
  return <AddressInput {...props} kind="ip" />;
}
export function MACInput(props: TextProps) {
  return <AddressInput {...props} kind="mac" />;
}
export function CoordinateInput({
  id,
  value,
  onChange,
  disabled,
  locale = 'en',
}: {
  id?: string;
  value: Coordinates;
  onChange: (value: Coordinates) => void;
  disabled?: boolean;
  locale?: string;
}) {
  const uid = useId(),
    base = id ?? uid,
    fa = locale.startsWith('fa');
  const update = (key: keyof Coordinates, next: number | string | null) =>
    onChange({ ...value, [key]: next });
  return (
    <div className="tpl-two">
      <div>
        <label htmlFor={base}>{fa ? 'عرض جغرافیایی' : 'Latitude'}</label>
        <NumericInput
          id={base}
          locale={locale}
          min={-90}
          max={90}
          disabled={disabled}
          value={value.latitude ?? undefined}
          onChange={(v) => update('latitude', v ?? null)}
          onInvalid={(v) => update('latitude', v)}
          unit="°"
        />
      </div>
      <div>
        <label htmlFor={`${base}-longitude`}>
          {fa ? 'طول جغرافیایی' : 'Longitude'}
        </label>
        <NumericInput
          id={`${base}-longitude`}
          locale={locale}
          min={-180}
          max={180}
          disabled={disabled}
          value={value.longitude ?? undefined}
          onChange={(v) => update('longitude', v ?? null)}
          onInvalid={(v) => update('longitude', v)}
          unit="°"
        />
      </div>
      {(value.latitude !== null || value.longitude !== null) &&
        !validCoordinates(value) && (
          <small className="tpl-error tpl-wide">
            {fa
              ? 'مختصات کامل و معتبر وارد کنید.'
              : 'Enter complete, valid coordinates.'}
          </small>
        )}
    </div>
  );
}
export function DurationInput({
  id,
  value,
  onChange,
  disabled,
  locale = 'en',
  min = 0,
  max,
}: {
  id?: string;
  value: number | string | null;
  onChange: (value: number | string | null) => void;
  disabled?: boolean;
  locale?: string;
  min?: number;
  max?: number;
}) {
  const [unit, setUnit] = useState<DurationUnit>('seconds');
  const fa = locale.startsWith('fa');
  const t = (a: string, b: string) => (fa ? a : b);
  const labels: Record<DurationUnit, string> = {
    seconds: t('ثانیه', 'Seconds'),
    minutes: t('دقیقه', 'Minutes'),
    hours: t('ساعت', 'Hours'),
    days: t('روز', 'Days'),
  };
  const shown =
    typeof value === 'number'
      ? value / durationUnits[unit]
      : (value ?? undefined);
  return (
    <div className="ds-duration">
      <NumericInput
        id={id}
        locale={locale}
        disabled={disabled}
        value={shown}
        min={min / durationUnits[unit]}
        max={max === undefined ? undefined : max / durationUnits[unit]}
        onChange={(n) =>
          onChange(n === undefined ? null : (durationSeconds(n, unit) ?? null))
        }
        onInvalid={(raw) => onChange(raw)}
      />
      <SelectField
        label={t('واحد زمان', 'Time unit')}
        disabled={disabled}
        value={unit}
        options={Object.entries(labels).map(([value, label]) => ({
          value,
          label,
        }))}
        onChange={(next) => setUnit(next as DurationUnit)}
      />
    </div>
  );
}
export function RatingInput({
  id,
  value,
  onChange,
  max = 5,
  disabled,
  locale = 'en',
  label,
}: {
  id?: string;
  value: number | null;
  onChange: (value: number | null) => void;
  max?: number;
  disabled?: boolean;
  locale?: string;
  label?: string;
}) {
  const count = Number.isSafeInteger(max) && max > 0 ? max : 5;
  const fa = locale.startsWith('fa'),
    fmt = new Intl.NumberFormat(locale);
  return (
    <div className="ds-rating">
      <RadioGroup
        id={id}
        className="ds-rating-options"
        value={value === null ? '' : String(value)}
        disabled={disabled}
        aria-label={label ?? (fa ? 'امتیاز' : 'Rating')}
        onValueChange={(v) => onChange(Number(v))}
      >
        {Array.from({ length: count }, (_, i) => i + 1).map((n) => (
          <label
            key={n}
            className="ds-rating-choice"
            data-filled={value !== null && n <= value}
          >
            <RadioGroupItem value={String(n)} aria-label={fmt.format(n)} />
            <Star
              size={22}
              fill={value !== null && n <= value ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
            <span>{fmt.format(n)}</span>
          </label>
        ))}
      </RadioGroup>
      {value !== null && (
        <Button
          size="sm"
          type="button"
          variant="ghost"
          disabled={disabled}
          onClick={() => onChange(null)}
        >
          {fa ? 'پاک‌کردن' : 'Clear'}
        </Button>
      )}
    </div>
  );
}
function JSONTree({ value, label }: { value: unknown; label: string }) {
  if (value === null || typeof value !== 'object')
    return (
      <div className="ds-json-leaf">
        <span>{label}</span>
        <code data-kind={value === null ? 'null' : typeof value}>
          {JSON.stringify(value)}
        </code>
      </div>
    );
  const entries = Object.entries(value);
  return (
    <Collapsible className="ds-json-node">
      <CollapsibleTrigger asChild>
        <Button variant="ghost" size="sm" type="button">
          <ChevronDown size={14} />
          <bdi>{label}</bdi>
          <small>
            {Array.isArray(value)
              ? `[${entries.length}]`
              : `{${entries.length}}`}
          </small>
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        {entries.map(([key, child]) => (
          <JSONTree key={key} label={key} value={child} />
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}
export function JSONInput({
  id,
  value,
  onChange,
  locale = 'en',
  disabled,
  invalid,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  locale?: string;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const parsed = useMemo(() => parseJSON(value), [value]),
    fa = locale.startsWith('fa');
  const t = (a: string, b: string) => (fa ? a : b);
  const [view, setView] = useState(false);
  return (
    <div
      className="ds-json-input"
      aria-invalid={invalid || (!!value && !parsed.ok)}
    >
      <div className="tpl-row">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || !parsed.ok}
          onClick={() => {
            if (parsed.ok) onChange(JSON.stringify(parsed.value, null, 2));
          }}
        >
          {t('قالب‌بندی', 'Format')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || !parsed.ok}
          onClick={() => {
            if (parsed.ok) onChange(JSON.stringify(parsed.value));
          }}
        >
          {t('فشرده‌سازی', 'Minify')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={!parsed.ok}
          aria-pressed={view}
          onClick={() => setView((v) => !v)}
        >
          {t('نمای درختی', 'Tree view')}
        </Button>
        <small
          role="status"
          className={value && !parsed.ok ? 'tpl-error' : undefined}
        >
          {value
            ? parsed.ok
              ? t('JSON معتبر', 'Valid JSON')
              : t('JSON نامعتبر', 'Invalid JSON')
            : ''}
        </small>
      </div>
      <CodeInput
        id={id}
        locale={locale}
        language="json"
        value={value}
        disabled={disabled}
        onChange={onChange}
      />
      {value && !parsed.ok && (
        <small dir="ltr" className="tpl-error">
          {parsed.error}
        </small>
      )}
      {view && parsed.ok && (
        <div dir="ltr" className="ds-json-tree">
          <JSONTree value={parsed.value} label="root" />
        </div>
      )}
    </div>
  );
}
