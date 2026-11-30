import { useEffect, useMemo, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { SearchSelect, type SearchSelectProps } from './SearchSelect';
import { Button } from '../ui/Button';
import { filterOptions, type Option } from './select-model';
import { fontFamilyCSS, fontOptions, localeOptions } from './picker-model';
import './specialized-pickers.css';

type SingleProps = {
  value: string;
  onChange: (value: string) => void;
  locale?: string;
  disabled?: boolean;
  id?: string;
  invalid?: boolean;
};
const t = (locale: string, fa: string, en: string) =>
  locale.startsWith('fa') ? fa : en;
type IconImports = Record<string, () => Promise<{ default: LucideIcon }>>;
let iconImports: Promise<IconImports> | undefined;
// v0.468.x exports the dynamic map at this subpath. Don't import all SVGs into the initial chunk.
function loadIcons() {
  return (iconImports ??= import('lucide-react/dynamicIconImports')
    .then((m) => m.default as IconImports)
    .catch((e) => {
      iconImports = undefined;
      throw e;
    }));
}
const iconCache = new Map<string, Promise<LucideIcon>>();
function loadIcon(name: string) {
  let pending = iconCache.get(name);
  if (!pending) {
    pending = loadIcons()
      .then((map) => {
        if (!Object.hasOwn(map, name)) throw new Error('Unknown icon');
        return map[name]!();
      })
      .then((m) => m.default)
      .catch((e) => {
        iconCache.delete(name);
        throw e;
      });
    iconCache.set(name, pending);
  }
  return pending;
}
function IconSample({ name }: { name: string }) {
  const [state, setState] = useState<{
    name: string;
    component: LucideIcon | null;
    failed: boolean;
  }>();
  useEffect(() => {
    let alive = true;
    loadIcon(name).then(
      (component) => {
        if (alive) setState({ name, component, failed: false });
      },
      () => {
        if (alive) setState({ name, component: null, failed: true });
      },
    );
    return () => {
      alive = false;
    };
  }, [name]);
  const Icon = state?.name === name ? state.component : null;
  return (
    <span className="ds-icon-sample" aria-hidden="true">
      {Icon ? (
        <Icon size={18} />
      ) : state?.name === name && state.failed ? (
        '?'
      ) : (
        <span className="ds-icon-pending" />
      )}
    </span>
  );
}
export async function availableIconNames(): Promise<string[]> {
  return Object.keys(await loadIcons()).sort();
}
export function IconPicker({
  value,
  onChange,
  locale = 'en',
  disabled,
  id,
  invalid,
  allowed,
}: SingleProps & { allowed?: readonly string[] }) {
  const load = useMemo(
    () => async (query: string, signal: AbortSignal) => {
      const names = await availableIconNames();
      signal.throwIfAborted();
      const permitted = allowed ? new Set(allowed) : undefined;
      return filterOptions(
        names
          .filter((name) => !permitted || permitted.has(name))
          .map((name) => ({ value: name, label: name })),
        query,
        locale,
      );
    },
    [allowed, locale],
  );
  const render = (option: Option) => (
    <span className="ds-picker-preview">
      <IconSample name={option.value} />
      <bdi>{option.label}</bdi>
    </span>
  );
  return (
    <SearchSelect
      id={id}
      invalid={invalid}
      locale={locale}
      disabled={disabled}
      placeholder={t(locale, 'انتخاب آیکون', 'Choose icon')}
      value={value ? [value] : []}
      onChange={(v) => onChange(v[0] ?? '')}
      loadOptions={load}
      renderOption={render}
      renderSelected={render}
    />
  );
}
const cssGenericFamilies = [
  'system-ui',
  'sans-serif',
  'serif',
  'monospace',
  'ui-sans-serif',
  'ui-serif',
  'ui-monospace',
  'cursive',
  'fantasy',
] as const;
type LocalFontsWindow = Window & {
  queryLocalFonts?: () => Promise<{ family: string }[]>;
};
/** Fonts are actual loaded CSS FontFace names, browser generic families, optional caller families,
 * and local font names only after explicit permission. No external font fetch. */
export function FontPicker({
  value,
  onChange,
  locale = 'en',
  disabled,
  id,
  invalid,
  families = [],
}: SingleProps & { families?: readonly string[] }) {
  const [loaded, setLoaded] = useState<string[]>([]),
    [local, setLocal] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    const fonts = document.fonts;
    if (!fonts) return;
    const read = () =>
      setLoaded(
        [...fonts].map((font) => font.family.replace(/^(["'])(.*)\1$/, '$2')),
      );
    read();
    fonts.addEventListener('loadingdone', read);
    return () => fonts.removeEventListener('loadingdone', read);
  }, []);
  const options = useMemo(
    () =>
      fontOptions(
        [
          ...cssGenericFamilies,
          ...families,
          ...loaded,
          ...local,
          ...(value ? [value] : []),
        ],
        locale,
      ),
    [families, loaded, local, value, locale],
  );
  const supported =
    typeof window !== 'undefined' &&
    typeof (window as LocalFontsWindow).queryLocalFonts === 'function';
  async function getLocal() {
    if (busy || disabled) return;
    setBusy(true);
    setError('');
    try {
      const fonts = await (window as LocalFontsWindow).queryLocalFonts?.();
      if (!fonts) throw new Error('Local Font Access is unavailable');
      setLocal(fonts.map((f) => f.family));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  const render = (option: Option) => (
    <span
      className="ds-picker-preview"
      style={{ fontFamily: fontFamilyCSS(option.value) }}
    >
      <bdi>{option.label}</bdi>
    </span>
  );
  return (
    <div className="ds-font-picker">
      <SearchSelect
        id={id}
        invalid={invalid}
        locale={locale}
        disabled={disabled}
        placeholder={t(locale, 'انتخاب فونت', 'Choose font')}
        value={value ? [value] : []}
        options={options}
        onChange={(v) => onChange(v[0] ?? '')}
        renderOption={render}
        renderSelected={render}
      />
      {supported && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || busy}
          onClick={() => void getLocal()}
        >
          {busy
            ? t(locale, 'در حال دریافت…', 'Loading…')
            : t(locale, 'فونت‌های نصب‌شده دستگاه', 'Load local fonts')}
        </Button>
      )}
      {error && (
        <small role="alert" className="tpl-error">
          {error}
        </small>
      )}
      {value && (
        <div
          className="ds-font-preview"
          style={{ fontFamily: fontFamilyCSS(value) }}
        >
          {t(locale, 'نمونه نوشتار فارسی ۱۲۳', 'The quick brown fox 123')}
        </div>
      )}
    </div>
  );
}
export function LocalePicker({
  codes,
  value,
  onChange,
  locale = 'en',
  disabled,
  id,
  invalid,
}: SingleProps & { codes: readonly string[] }) {
  const options = useMemo(() => localeOptions(codes, locale), [codes, locale]);
  return (
    <SearchSelect
      id={id}
      invalid={invalid}
      locale={locale}
      disabled={disabled}
      placeholder={t(locale, 'زبان و منطقه', 'Language and region')}
      value={value ? [value] : []}
      options={options}
      onChange={(v) => onChange(v[0] ?? '')}
    />
  );
}
/** Entity data and its authorization come from the consuming app, not this UI. */
export function EntityPicker({
  value,
  onChange,
  ...props
}: Omit<SearchSelectProps, 'value' | 'onChange' | 'multiple'> & {
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <SearchSelect
      {...props}
      value={value ? [value] : []}
      onChange={(ids) => onChange(ids[0] ?? '')}
    />
  );
}
