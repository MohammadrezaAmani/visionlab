import { Input } from '../ui/Input';
import { SelectField } from '../ui/SelectField';
import { SearchSelect, NumericInput } from './controls';
import { asciiDigits } from './model';
import {
  currencyDigits,
  normalizeMoney,
  convertQuantity,
  formatMask,
  type Money,
  type Unit,
  type Quantity,
} from './quantity-model';
const direction = (locale: string) =>
  /^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr';
export function MeasurementInput({
  value,
  onChange,
  units,
  id,
  locale = 'en',
  disabled,
}: {
  value: Quantity;
  onChange: (v: Quantity) => void;
  units: readonly Unit[];
  id?: string;
  locale?: string;
  disabled?: boolean;
}) {
  const current = units.find((u) => u.id === value.unit),
    t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  return (
    <div className="tpl-quantity">
      <NumericInput
        id={id}
        aria-label={t('مقدار', 'Value')}
        disabled={disabled}
        locale={locale}
        value={value.value ?? undefined}
        onChange={(v) => onChange({ ...value, value: v ?? null })}
        onInvalid={(v) => onChange({ ...value, value: v })}
      />
      <SelectField
        label={t('واحد', 'Unit')}
        dir={direction(locale)}
        disabled={disabled}
        value={value.unit}
        options={units
          .filter((u) => !current || u.dimension === current.dimension)
          .map((u) => ({ value: u.id, label: u.label }))}
        onChange={(unit) => {
          const next = units.find((u) => u.id === unit);
          if (!next) return;
          const converted =
            current && typeof value.value === 'number'
              ? convertQuantity(value.value, current, next)
              : value.value;
          onChange({ unit, value: converted ?? null });
        }}
      />
    </div>
  );
}
export function MoneyInput({
  value,
  onChange,
  id,
  locale = 'en',
  disabled,
  currencies = Intl.supportedValuesOf('currency'),
}: {
  value: Money;
  onChange: (v: Money) => void;
  id?: string;
  locale?: string;
  disabled?: boolean;
  currencies?: readonly string[];
}) {
  const names = new Intl.DisplayNames([locale], { type: 'currency' }),
    t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  return (
    <div className="tpl-quantity">
      <Input
        id={id}
        dir="ltr"
        inputMode="decimal"
        aria-label={t('مبلغ', 'Amount')}
        aria-invalid={!!value.amount && !normalizeMoney(value)}
        disabled={disabled}
        value={value.amount}
        onChange={(e) =>
          onChange({ ...value, amount: asciiDigits(e.target.value) })
        }
        onBlur={() => {
          const valid = normalizeMoney(value);
          if (valid) onChange(valid);
        }}
      />
      <SearchSelect
        locale={locale}
        disabled={disabled}
        placeholder={t('واحد پول', 'Currency')}
        value={value.currency ? [value.currency] : []}
        options={currencies
          .filter((c) => currencyDigits(c) !== undefined)
          .map((c) => ({ value: c, label: `${c} · ${names.of(c) ?? c}` }))}
        onChange={(v) => onChange({ ...value, currency: v[0] ?? '' })}
      />
    </div>
  );
}
export function MaskedInput({
  mask,
  value,
  onChange,
  id,
  disabled,
}: {
  mask: string;
  value: string;
  onChange: (v: string) => void;
  id?: string;
  disabled?: boolean;
}) {
  return (
    <Input
      id={id}
      dir="ltr"
      disabled={disabled}
      aria-invalid={!!value && !formatMask(value, mask).complete}
      value={value}
      placeholder={mask}
      onChange={(e) => {
        const raw = e.target.value,
          formatted = formatMask(raw, mask);
        onChange(
          formatted.complete || formatted.value.length >= raw.length
            ? formatted.value
            : raw,
        );
      }}
    />
  );
}
