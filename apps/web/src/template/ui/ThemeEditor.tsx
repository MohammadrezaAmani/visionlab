import { useId, useRef, useState, type CSSProperties } from 'react';
import { Download, Palette, Plus, Trash2, Upload } from 'lucide-react';
import { Button } from './Button';
import { Input } from './Input';
import { SelectField } from './SelectField';
import { useConfirm } from './ConfirmProvider';
import { ColorPicker } from '../forms/ColorPicker';
import { NumericInput } from '../forms/controls';
import { useThemeLibrary } from './ThemeProvider';
import {
  activateTheme,
  decodeTheme,
  decodeTokens,
  deleteTheme,
  opaqueHex,
  putTheme,
  themeColors,
  themeContrast,
  themeStyle,
  type CustomTheme,
  type ThemeColor,
  type ThemeTokens,
} from './theme-model';
import './theme-editor.css';
const labels: Record<ThemeColor, [string, string]> = {
  page: ['پس‌زمینه', 'Page'],
  surface: ['سطح', 'Surface'],
  'surface-2': ['کنترل‌ها', 'Controls'],
  'surface-3': ['سطح برجسته', 'Raised surface'],
  border: ['حاشیه', 'Border'],
  text: ['متن', 'Text'],
  muted: ['متن فرعی', 'Muted text'],
  accent: ['رنگ اصلی', 'Accent'],
  'accent-hover': ['رنگ Hover', 'Accent hover'],
  'accent-fg': ['متن دکمه اصلی', 'Accent text'],
};
function captureTokens(): ThemeTokens {
  const css = getComputedStyle(document.documentElement);
  const canvas = document.createElement('canvas').getContext('2d');
  function color(name: string) {
    const v = css.getPropertyValue(`--${name}`).trim();
    try {
      return opaqueHex(v);
    } catch {
      if (!canvas) throw new Error(`Cannot read color ${name}`);
      canvas.fillStyle = '#010203';
      canvas.fillStyle = v;
      return opaqueHex(canvas.fillStyle);
    }
  }
  return decodeTokens({
    ...Object.fromEntries(themeColors.map((k) => [k, color(k)])),
    radius: Math.round(parseFloat(css.getPropertyValue('--radius'))),
    controlRadius: Math.round(
      parseFloat(css.getPropertyValue('--tpl-control-radius')),
    ),
  });
}
export function ThemeEditor({ locale = 'en' }: { locale?: string }) {
  const { base, library, setLibrary, error: storageError } = useThemeLibrary(),
    confirm = useConfirm(),
    id = useId();
  const t = (a: string, b: string) => (locale.startsWith('fa') ? a : b);
  const [draft, setDraft] = useState<CustomTheme | null>(null),
    [error, setError] = useState(''),
    [previewCount, setPreviewCount] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  const current = draft?.base === base ? draft : null,
    items = library.themes.filter((theme) => theme.base === base),
    active = library.active[base] ?? '';
  let tokens: ThemeTokens | undefined;
  try {
    if (current) tokens = decodeTokens(current.tokens);
  } catch {
    /* invalid intermediate color text is editable */
  }
  function create() {
    try {
      setDraft({
        id: crypto.randomUUID(),
        name: t('تم جدید', 'New theme'),
        base,
        tokens: captureTokens(),
      });
      setError('');
    } catch (e) {
      setError(String(e));
    }
  }
  function save() {
    if (!current) return;
    try {
      setLibrary(putTheme(library, current, true));
      setDraft(null);
      setError('');
    } catch (e) {
      setError(String(e));
    }
  }
  async function remove() {
    if (!current) return;
    if (
      await confirm({
        title: t('حذف تم', 'Delete theme'),
        description: current.name,
        destructive: true,
      })
    ) {
      setLibrary(deleteTheme(library, current.id));
      setDraft(null);
    }
  }
  function exportTheme() {
    if (!current) return;
    try {
      const theme = decodeTheme(current),
        url = URL.createObjectURL(
          new Blob([JSON.stringify(theme, null, 2)], {
            type: 'application/json',
          }),
        );
      const a = document.createElement('a');
      a.href = url;
      a.download = 'custom-theme.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setError('');
    } catch (e) {
      setError(String(e));
    }
  }
  async function importTheme(f: File) {
    try {
      const parsed = decodeTheme(JSON.parse(await f.text()));
      if (parsed.base !== base)
        throw new Error(
          t(
            'ابتدا تم پایه مرتبط را انتخاب کنید.',
            'Select the matching base theme first.',
          ),
        );
      setDraft({ ...parsed, id: crypto.randomUUID() });
      setError('');
    } catch (e) {
      setError(String(e));
    }
  }
  return (
    <section className="ds-theme-editor" aria-labelledby={`${id}-title`}>
      <header>
        <h3 id={`${id}-title`}>
          <Palette size={19} />
          {t('تم‌های شخصی', 'Custom themes')}
        </h3>
        <p>
          {t(
            'تم‌های شخصی برای هر تم پایه جداگانه ذخیره می‌شوند.',
            'Custom themes are saved separately for each base theme.',
          )}
        </p>
      </header>
      <div className="ds-theme-toolbar">
        <SelectField
          label={t('تم فعال', 'Active theme')}
          value={active}
          onChange={(v) =>
            setLibrary(activateTheme(library, base, v || undefined))
          }
          options={[
            { value: '', label: t('پیش‌فرض', 'Built-in') },
            ...items.map((theme) => ({ value: theme.id, label: theme.name })),
          ]}
        />
        <Button variant="outline" onClick={create}>
          <Plus size={16} />
          {t('تم جدید', 'New')}
        </Button>
        <Button variant="outline" onClick={() => file.current?.click()}>
          <Upload size={16} />
          {t('ورود', 'Import')}
        </Button>
        <input
          ref={file}
          type="file"
          hidden
          accept=".json,application/json"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void importTheme(f);
            e.target.value = '';
          }}
        />
      </div>
      {items.length > 0 && (
        <SelectField
          label={t('ویرایش تم', 'Edit a theme')}
          value={current?.id ?? ''}
          onChange={(v) => {
            setDraft(items.find((theme) => theme.id === v) ?? null);
            setError('');
          }}
          options={[
            {
              value: '',
              label: t('انتخاب تم برای ویرایش', 'Choose a theme to edit'),
            },
            ...items.map((theme) => ({ value: theme.id, label: theme.name })),
          ]}
        />
      )}{' '}
      {current && (
        <div className="ds-theme-workspace">
          <div className="ds-theme-fields">
            <label htmlFor={`${id}-name`}>{t('نام تم', 'Theme name')}</label>
            <Input
              id={`${id}-name`}
              value={current.name}
              onChange={(e) => setDraft({ ...current, name: e.target.value })}
            />
            <div className="ds-theme-colors">
              {themeColors.map((k) => (
                <div key={k}>
                  <label htmlFor={`${id}-${k}`}>
                    {labels[k][locale.startsWith('fa') ? 0 : 1]}
                  </label>
                  <ColorPicker
                    allowAlpha={false}
                    id={`${id}-${k}`}
                    locale={locale}
                    value={current.tokens[k]}
                    onChange={(v) =>
                      setDraft((old) =>
                        old
                          ? { ...old, tokens: { ...old.tokens, [k]: v } }
                          : old,
                      )
                    }
                  />
                </div>
              ))}
            </div>
            <div className="ds-theme-colors">
              {(['radius', 'controlRadius'] as const).map((k) => (
                <div key={k}>
                  <label htmlFor={`${id}-${k}`}>
                    {k === 'radius'
                      ? t('گردی پنل', 'Panel radius')
                      : t('گردی کنترل', 'Control radius')}
                  </label>
                  <NumericInput
                    id={`${id}-${k}`}
                    locale={locale}
                    min={0}
                    max={32}
                    step={1}
                    integer
                    value={current.tokens[k]}
                    onChange={(v) => {
                      if (v !== undefined)
                        setDraft((old) =>
                          old
                            ? { ...old, tokens: { ...old.tokens, [k]: v } }
                            : old,
                        );
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
          <aside
            className="ds-theme-preview"
            aria-label={t('پیش‌نمایش', 'Preview')}
            style={tokens ? (themeStyle(tokens) as CSSProperties) : undefined}
          >
            <div className="ds-theme-preview-panel">
              <strong>{t('پیش‌نمایش زنده', 'Live preview')}</strong>
              <p>
                {t('نمونه سطح و متن فرعی', 'Sample surface and muted text')}
              </p>
              <Input
                value={t('نمونه ورودی', 'Sample input')}
                readOnly
                aria-label={t('نمونه ورودی', 'Sample input')}
              />
              <div className="ds-theme-toolbar">
                <Button
                  type="button"
                  onClick={() => setPreviewCount((n) => n + 1)}
                >
                  {t('اصلی', 'Primary')} · {previewCount}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPreviewCount(0)}
                >
                  {t('بازنشانی', 'Reset')}
                </Button>
              </div>
            </div>
            {tokens && (
              <div className="ds-theme-contrast">
                {themeContrast(tokens).map((row) => (
                  <div key={row.pair}>
                    <span dir="ltr">{row.pair}</span>
                    <output dir="ltr">{row.ratio.toFixed(2)}:1</output>
                    <span>
                      {row.ratio >= 4.5
                        ? 'AA'
                        : t('کنتراست کم', 'Low contrast')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </aside>
          <footer className="ds-theme-toolbar">
            <Button disabled={!tokens || !current.name.trim()} onClick={save}>
              {t('ذخیره و اعمال', 'Save & apply')}
            </Button>
            <Button
              variant="outline"
              disabled={!tokens || !current.name.trim()}
              onClick={exportTheme}
            >
              <Download size={16} />
              {t('خروجی', 'Export')}
            </Button>
            <Button variant="ghost" onClick={() => setDraft(null)}>
              {t('لغو', 'Cancel')}
            </Button>
            {items.some((theme) => theme.id === current.id) && (
              <Button variant="destructive" onClick={() => void remove()}>
                <Trash2 size={16} />
                {t('حذف', 'Delete')}
              </Button>
            )}
          </footer>
          {!tokens && (
            <p role="alert">
              {t(
                'رنگ‌ها باید HEX بدون شفافیت باشند.',
                'Colors must be opaque HEX values.',
              )}
            </p>
          )}
        </div>
      )}
      {(error || storageError) && (
        <p className="tpl-error" role="alert">
          {error || storageError}
        </p>
      )}
    </section>
  );
}
