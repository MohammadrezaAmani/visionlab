import './rich-editor.css';
import { Button } from '../ui/Button';
import { useEffect, useMemo, useState } from 'react';
import { SearchSelect } from './controls';
export type GeoLocation = { country: string; state: string; city: string };
export type GeoDataset = typeof import('country-state-city');
let dataset: Promise<GeoDataset> | undefined;
export function loadGeoDataset() {
  return (dataset ??= import('country-state-city').catch((e) => {
    dataset = undefined;
    throw e;
  }));
}
export function LocationPicker({
  value,
  onChange,
  locale = 'en',
  disabled,
  id,
}: {
  value: GeoLocation;
  onChange: (value: GeoLocation) => void;
  locale?: string;
  disabled?: boolean;
  id?: string;
}) {
  const [data, setData] = useState<GeoDataset>(),
    [error, setError] = useState(false),
    [retry, setRetry] = useState(0),
    t = (a: string, b: string) => (locale.startsWith('fa') ? a : b);
  useEffect(() => {
    let active = true;
    setError(false);
    loadGeoDataset().then(
      (result) => {
        if (active) setData(result);
      },
      () => {
        if (active) setError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [retry]);
  const options = useMemo(() => {
    const names = new Intl.DisplayNames([locale], { type: 'region' }),
      countries =
        data?.Country.getAllCountries()
          .map((c) => ({
            value: c.isoCode,
            label: names.of(c.isoCode) ?? c.name,
          }))
          .sort((a, b) => a.label.localeCompare(b.label, locale)) ?? [],
      states =
        data?.State.getStatesOfCountry(value.country).map((s) => ({
          value: s.isoCode,
          label: s.name,
        })) ?? [],
      cities =
        (value.state
          ? data?.City.getCitiesOfState(value.country, value.state)
          : data?.City.getCitiesOfCountry(value.country)) ?? [];
    return {
      countries,
      states,
      cities: [...new Set(cities.map((c) => c.name))]
        .sort((a, b) => a.localeCompare(b, locale))
        .map((name) => ({ value: name, label: name })),
    };
  }, [data, locale, value.country, value.state]);
  if (error)
    return (
      <div role="alert">
        {t(
          'داده جغرافیایی بارگذاری نشد.',
          'Geographic dataset failed to load.',
        )}{' '}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setRetry((n) => n + 1)}
        >
          {t('تلاش مجدد', 'Retry')}
        </Button>
      </div>
    );
  if (!data)
    return (
      <p role="status">
        {t('در حال بارگذاری داده جغرافیایی…', 'Loading geographic dataset…')}
      </p>
    );
  return (
    <div className="geo-picker">
      <SearchSelect
        id={id}
        locale={locale}
        disabled={disabled}
        placeholder={t('کشور', 'Country')}
        options={options.countries}
        value={value.country ? [value.country] : []}
        onChange={(v) => onChange({ country: v[0] ?? '', state: '', city: '' })}
      />
      <SearchSelect
        locale={locale}
        disabled={disabled || !value.country || !options.states.length}
        placeholder={t('استان / منطقه', 'State / region')}
        options={options.states}
        value={value.state ? [value.state] : []}
        onChange={(v) => onChange({ ...value, state: v[0] ?? '', city: '' })}
      />
      <SearchSelect
        locale={locale}
        disabled={
          disabled ||
          !value.country ||
          (!!options.states.length && !value.state)
        }
        placeholder={t('شهر', 'City')}
        options={options.cities}
        value={value.city ? [value.city] : []}
        onChange={(v) => onChange({ ...value, city: v[0] ?? '' })}
      />
    </div>
  );
}
