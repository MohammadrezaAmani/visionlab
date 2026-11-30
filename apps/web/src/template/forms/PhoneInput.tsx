import { useMemo, useState } from 'react';
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from 'libphonenumber-js/max';
import { SearchSelect } from './controls';
import { Input } from '../ui/Input';
import { asciiDigits } from './model';
export function normalizePhone(
  value: string,
  country?: CountryCode,
): string | undefined {
  const parsed = parsePhoneNumberFromString(asciiDigits(value), {
    defaultCountry: country,
    extract: false,
  });
  return parsed?.isValid() && !parsed.ext ? String(parsed.number) : undefined;
}
function countryOptions(locale: string, withDialing: boolean) {
  const names = new Intl.DisplayNames([locale], { type: 'region' });
  return getCountries()
    .map((code) => ({
      value: code,
      label: `${names.of(code) ?? code}${withDialing ? ` (+${getCountryCallingCode(code)})` : ''}`,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, locale));
}
export function PhoneInput({
  value,
  onChange,
  locale = 'en',
  defaultCountry = 'US',
  disabled,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  locale?: string;
  defaultCountry?: CountryCode;
  disabled?: boolean;
  id?: string;
}) {
  const [country, setCountry] = useState<CountryCode>(defaultCountry),
    t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const options = useMemo(() => countryOptions(locale, true), [locale]),
    parsed = parsePhoneNumberFromString(value, {
      defaultCountry: country,
      extract: false,
    }),
    selected = value.startsWith('+') ? (parsed?.country ?? country) : country;
  return (
    <div className="tpl-quantity">
      <SearchSelect
        disabled={disabled}
        locale={locale}
        placeholder={t('کشور', 'Country')}
        options={options}
        value={[selected]}
        onChange={(v) => {
          const next = v[0] as CountryCode | undefined;
          if (!next || !getCountries().includes(next)) return;
          setCountry(next);
          if (value) {
            const national = parsed?.nationalNumber ?? value.replace(/^\+/, '');
            onChange(normalizePhone(national, next) ?? national);
          }
        }}
      />
      <Input
        id={id}
        dir="ltr"
        type="tel"
        autoComplete="tel"
        inputMode="tel"
        aria-label={t('شماره تلفن', 'Phone number')}
        value={value}
        disabled={disabled}
        aria-invalid={!!value && !normalizePhone(value, selected)}
        onChange={(e) => {
          const raw = asciiDigits(e.target.value);
          onChange(normalizePhone(raw, selected) ?? raw);
        }}
      />
      {value && (
        <small role="status">
          {normalizePhone(value, selected) ??
            t(
              'شماره را کامل و معتبر وارد کنید',
              'Enter a complete valid phone number',
            )}
        </small>
      )}
    </div>
  );
}
export function CountrySelect({
  value,
  onChange,
  locale = 'en',
  disabled,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  locale?: string;
  disabled?: boolean;
  id?: string;
}) {
  const options = useMemo(() => countryOptions(locale, false), [locale]);
  return (
    <SearchSelect
      id={id}
      locale={locale}
      disabled={disabled}
      options={options}
      value={value ? [value] : []}
      onChange={(v) => onChange(v[0] ?? '')}
    />
  );
}
