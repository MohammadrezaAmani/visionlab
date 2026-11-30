import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { SelectField } from '../ui/SelectField';
import {
  colorHarmony,
  contrastRatio,
  decodePalette,
  parseHex,
  rememberColor,
  toHex,
  type ColorPalette,
} from './color-model';
const key = 'frontend-template.colors.v1';
export function readColorPalette(): ColorPalette {
  try {
    return decodePalette(JSON.parse(localStorage.getItem(key) ?? 'null'));
  } catch {
    return decodePalette(null);
  }
}
export function recordRecentColor(value: string) {
  try {
    localStorage.setItem(
      key,
      JSON.stringify(rememberColor(readColorPalette(), value)),
    );
  } catch {
    /* storage optional */
  }
}
export function ColorPalettePanel({
  value,
  onChange,
  locale,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  locale: string;
  disabled?: boolean;
}) {
  const t = (a: string, b: string) => (locale.startsWith('fa') ? a : b),
    dir = /^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr';
  const [palette, setPalette] = useState<ColorPalette>(readColorPalette),
    [background, setBackground] = useState('#ffffff'),
    [harmony, setHarmony] = useState<'complementary' | 'analogous' | 'triadic'>(
      'complementary',
    );
  const current = parseHex(value),
    bg = parseHex(background),
    ratio = current && bg ? contrastRatio(current, bg) : undefined;
  function update(next: ColorPalette) {
    setPalette(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* state remains usable */
    }
  }
  function select(v: string) {
    update(rememberColor(palette, v));
    onChange(v);
  }
  const swatch = (v: string) => (
    <Button
      key={v}
      type="button"
      variant="outline"
      size="icon-sm"
      aria-label={v}
      title={v}
      disabled={disabled}
      aria-pressed={v === value}
      onClick={() => select(v)}
    >
      <span className="tpl-color-swatch" style={{ backgroundColor: v }} />
    </Button>
  );
  return (
    <div className="ds-color-palette">
      <div className="tpl-row">
        <strong>{t('رنگ‌های ذخیره‌شده', 'Saved colors')}</strong>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label={t('ذخیره رنگ فعلی', 'Save current color')}
          disabled={
            disabled ||
            !current ||
            palette.saved.includes(current ? toHex(current) : '')
          }
          onClick={() => {
            if (current)
              update({
                ...rememberColor(palette, value),
                saved: [...palette.saved, toHex(current)],
              });
          }}
        >
          <Plus size={15} />
        </Button>
      </div>
      {palette.saved.length ? (
        <div className="ds-color-swatches">
          {palette.saved.map((v) => (
            <div key={v} className="ds-color-saved">
              {swatch(v)}
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                disabled={disabled}
                aria-label={`${t('حذف', 'Remove')} ${v}`}
                onClick={() =>
                  update({
                    ...palette,
                    saved: palette.saved.filter((x) => x !== v),
                  })
                }
              >
                <X size={12} />
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <small>{t('هنوز رنگی ذخیره نشده.', 'No saved colors.')}</small>
      )}
      <div className="tpl-row">
        <strong>{t('رنگ‌های اخیر', 'Recent colors')}</strong>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled || !current}
          onClick={() => update(rememberColor(palette, value))}
        >
          {t('ثبت رنگ فعلی', 'Remember current')}
        </Button>
      </div>
      <div className="ds-color-swatches">{palette.recent.map(swatch)}</div>
      <label>
        {t('هارمونی رنگ', 'Color harmony')}
        <SelectField
          dir={dir}
          label={t('هارمونی رنگ', 'Color harmony')}
          value={harmony}
          options={[
            { value: 'complementary', label: t('مکمل', 'Complementary') },
            { value: 'analogous', label: t('هم‌خانواده', 'Analogous') },
            { value: 'triadic', label: t('سه‌گانه', 'Triadic') },
          ]}
          onChange={(v) => setHarmony(v as typeof harmony)}
        />
      </label>
      <div className="ds-color-swatches">
        {current &&
          colorHarmony(current, harmony).map((v, i) => (
            <span key={i}>{swatch(v)}</span>
          ))}
      </div>
      <label>
        {t('پس‌زمینه برای بررسی کنتراست', 'Contrast background')}
        <Input
          dir="ltr"
          value={background}
          onChange={(e) => setBackground(e.target.value)}
          aria-invalid={!bg || bg.a !== 1}
        />
      </label>
      {ratio !== undefined ? (
        <div
          className="ds-contrast-preview"
          style={{ color: value, backgroundColor: background }}
        >
          <strong>{ratio.toFixed(2)}:1</strong>
          <span>
            AA{' '}
            {ratio >= 4.5
              ? t('متن عادی', 'Normal text')
              : ratio >= 3
                ? t('فقط متن بزرگ', 'Large text only')
                : t('ناموفق', 'Fail')}
          </span>
          <span>
            AAA{' '}
            {ratio >= 7
              ? t('متن عادی', 'Normal text')
              : ratio >= 4.5
                ? t('فقط متن بزرگ', 'Large text only')
                : t('ناموفق', 'Fail')}
          </span>
        </div>
      ) : (
        <small>
          {t(
            'پس‌زمینه باید رنگ معتبر و کدر باشد.',
            'Background must be a valid opaque color.',
          )}
        </small>
      )}
    </div>
  );
}
