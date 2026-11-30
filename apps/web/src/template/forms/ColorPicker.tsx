import { useState } from 'react';
import { Plus, Trash2, Pipette } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from '@/template/shadcn/popover';
import { Slider } from '@/template/shadcn/slider';
import {
  parseHex,
  toHex,
  toHSV,
  toHSL,
  fromHSV,
  fromHSL,
  toCMYK,
  fromCMYK,
  toOKLab,
  toOKLCH,
  fromOKLab,
  fromOKLCH,
  gradientCSS,
  type RGBA,
  type Gradient,
} from './color-model';
import { ColorPalettePanel, recordRecentColor } from './ColorPalettePanel';
import { SelectField } from '../ui/SelectField';
export function ColorPicker({
  value,
  onChange,
  id,
  disabled,
  locale = 'en',
  swatches = [],
  allowAlpha = true,
}: {
  value: string;
  onChange: (v: string) => void;
  id?: string;
  disabled?: boolean;
  locale?: string;
  swatches?: readonly string[];
  allowAlpha?: boolean;
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en),
    dir = /^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr';
  const [mode, setMode] = useState('rgb'),
    [error, setError] = useState(''),
    [clipped, setClipped] = useState(false);
  const parsed = parseHex(value),
    color = parsed ?? { r: 0, g: 0, b: 0, a: 1 },
    valid = !!parsed && (allowAlpha || parsed.a === 1);
  function choose(v: string) {
    const c = parseHex(v);
    if (c) onChange(allowAlpha ? v : toHex({ ...c, a: 1 }));
  }
  const hsl = toHSL(color),
    hsv = toHSV(color);
  const cmyk = toCMYK(color),
    lab = toOKLab(color),
    lch = toOKLCH(color);
  const channels =
    mode === 'rgb'
      ? [color.r, color.g, color.b]
      : mode === 'hsl'
        ? [hsl.h, hsl.s, hsl.l]
        : mode === 'hsv'
          ? [hsv.h, hsv.s, hsv.v]
          : mode === 'cmyk'
            ? [cmyk.c, cmyk.m, cmyk.y, cmyk.k]
            : mode === 'oklab'
              ? [lab.l, lab.a, lab.b]
              : [lch.l, lch.c, lch.h];
  const names =
    mode === 'rgb'
      ? [t('قرمز', 'Red'), t('سبز', 'Green'), t('آبی', 'Blue')]
      : mode === 'hsl'
        ? [t('فام', 'Hue'), t('اشباع', 'Saturation'), t('روشنایی', 'Lightness')]
        : mode === 'hsv'
          ? [t('فام', 'Hue'), t('اشباع', 'Saturation'), t('مقدار', 'Value')]
          : mode === 'cmyk'
            ? ['C', 'M', 'Y', 'K']
            : mode === 'oklab'
              ? ['L', 'a', 'b']
              : ['L', 'C', 'H'];
  function range(i: number) {
    return mode === 'oklab'
      ? { min: i === 0 ? 0 : -0.4, max: i === 0 ? 1 : 0.4, step: 0.001 }
      : mode === 'oklch'
        ? {
            min: 0,
            max: i === 0 ? 1 : i === 1 ? 0.4 : 360,
            step: i === 2 ? 1 : 0.001,
          }
        : {
            min: 0,
            max:
              mode === 'rgb'
                ? 255
                : mode === 'cmyk'
                  ? 100
                  : i === 0
                    ? 360
                    : 100,
            step: 1,
          };
  }
  function update(i: number, n: number) {
    const c = channels.map((v, j) => (j === i ? n : v));
    setClipped(false);
    let next: RGBA;
    if (mode === 'oklab' || mode === 'oklch') {
      const result =
        mode === 'oklab'
          ? fromOKLab({ l: c[0]!, a: c[1]!, b: c[2]! }, color.a)
          : fromOKLCH({ l: c[0]!, c: c[1]!, h: c[2]! }, color.a);
      next = result.color;
      setClipped(result.clipped);
    } else
      next =
        mode === 'rgb'
          ? { r: c[0]!, g: c[1]!, b: c[2]!, a: color.a }
          : mode === 'hsl'
            ? fromHSL({ h: c[0]!, s: c[1]!, l: c[2]! }, color.a)
            : mode === 'hsv'
              ? fromHSV({ h: c[0]!, s: c[1]!, v: c[2]! }, color.a)
              : fromCMYK({ c: c[0]!, m: c[1]!, y: c[2]!, k: c[3]! }, color.a);
    onChange(toHex(allowAlpha ? next : { ...next, a: 1 }));
  }
  const EyeDropper =
    typeof window === 'undefined'
      ? undefined
      : (
          window as unknown as {
            EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
          }
        ).EyeDropper;
  async function sample() {
    if (!EyeDropper) return;
    setError('');
    try {
      const result = await new EyeDropper().open();
      if (parseHex(result.sRGBHex)) onChange(result.sRGBHex);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError'))
        setError(String(e));
    }
  }
  return (
    <div className="tpl-input-group">
      <Popover
        onOpenChange={(open) => {
          if (!open && valid) recordRecentColor(value);
        }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            disabled={disabled}
            aria-label={t('انتخاب رنگ', 'Choose color')}
          >
            <span
              className="tpl-color-swatch"
              style={{ backgroundColor: valid ? value : 'transparent' }}
            />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          dir={dir}
          className="tpl-color-popover tpl-color-expanded"
        >
          <div
            className="tpl-color-preview"
            style={{ backgroundColor: valid ? value : '#000000' }}
          />
          <SelectField
            dir={dir}
            label={t('مدل رنگ', 'Color model')}
            value={mode}
            onChange={(v) => {
              setMode(v);
              setClipped(false);
            }}
            options={['rgb', 'hsl', 'hsv', 'cmyk', 'oklab', 'oklch'].map(
              (v) => ({ value: v, label: v.toUpperCase() }),
            )}
          />
          <div className="tpl-color-channels">
            {names.map((label, i) => (
              <div key={label}>
                <span>{label}</span>
                <output>
                  {Number(channels[i]!.toFixed(range(i).step === 1 ? 0 : 3))}
                </output>
                <Slider
                  dir="ltr"
                  aria-label={label}
                  {...range(i)}
                  disabled={disabled}
                  value={[
                    Number(channels[i]!.toFixed(range(i).step === 1 ? 0 : 3)),
                  ]}
                  onValueChange={(v) => {
                    if (v[0] !== undefined) update(i, v[0]);
                  }}
                />
              </div>
            ))}
            {allowAlpha && (
              <div>
                <span>{t('شفافیت', 'Opacity')}</span>
                <output>{Math.round(color.a * 100)}%</output>
                <Slider
                  dir="ltr"
                  aria-label={t('شفافیت', 'Opacity')}
                  min={0}
                  max={100}
                  step={1}
                  disabled={disabled}
                  value={[Math.round(color.a * 100)]}
                  onValueChange={(v) =>
                    onChange(toHex({ ...color, a: (v[0] ?? 100) / 100 }))
                  }
                />
              </div>
            )}
          </div>
          {swatches.length > 0 && (
            <div className="tpl-row">
              {swatches
                .filter((v) => !!parseHex(v))
                .map((v) => (
                  <Button
                    key={v}
                    type="button"
                    size="icon"
                    variant="outline"
                    aria-label={v}
                    disabled={disabled}
                    aria-pressed={v === value}
                    onClick={() => choose(v)}
                  >
                    <span
                      className="tpl-color-swatch"
                      style={{ backgroundColor: v }}
                    />
                  </Button>
                ))}
            </div>
          )}
          {EyeDropper && (
            <Button
              type="button"
              variant="outline"
              disabled={disabled}
              onClick={() => void sample()}
            >
              <Pipette size={15} />
              {t('نمونه‌گیری از صفحه', 'Sample screen')}
            </Button>
          )}
          {clipped && (
            <small role="status">
              {t(
                'رنگ خارج از گستره sRGB بود و به نزدیک‌ترین کانال‌های مجاز محدود شد.',
                'Out-of-gamut channels were clipped to sRGB.',
              )}
            </small>
          )}
          <ColorPalettePanel
            value={value}
            onChange={choose}
            locale={locale}
            disabled={disabled}
          />
          {error && <small role="alert">{error}</small>}
        </PopoverContent>
      </Popover>
      <Input
        id={id}
        disabled={disabled}
        dir="ltr"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          if (valid) recordRecentColor(value);
        }}
        aria-invalid={!!value && !valid}
        placeholder="#RRGGBB"
      />
    </div>
  );
}
export function GradientPicker({
  value,
  onChange,
  locale = 'en',
  disabled,
  id,
}: {
  value: Gradient;
  onChange: (v: Gradient) => void;
  locale?: string;
  disabled?: boolean;
  id?: string;
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en),
    css = gradientCSS(value);
  return (
    <div className="tpl-gradient">
      <div className="tpl-color-preview" style={{ background: css }} />
      <SelectField
        label={t('نوع گرادیان', 'Gradient type')}
        dir={/^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr'}
        disabled={disabled}
        value={value.kind ?? 'linear'}
        onChange={(kind) =>
          onChange({ ...value, kind: kind as Gradient['kind'] })
        }
        options={[
          { value: 'linear', label: t('خطی', 'Linear') },
          { value: 'radial', label: t('شعاعی', 'Radial') },
          { value: 'conic', label: t('مخروطی', 'Conic') },
        ]}
      />
      {value.kind !== 'radial' && (
        <label>
          {t('زاویه', 'Angle')} <output>{value.angle}°</output>
          <Slider
            id={id}
            dir="ltr"
            aria-label={t('زاویه', 'Angle')}
            min={0}
            max={360}
            value={[value.angle]}
            disabled={disabled}
            onValueChange={(v) => onChange({ ...value, angle: v[0] ?? 0 })}
          />
        </label>
      )}
      {value.stops.map((stop) => (
        <div className="tpl-gradient-stop" key={stop.id}>
          <ColorPicker
            locale={locale}
            value={stop.color}
            disabled={disabled}
            onChange={(color) =>
              onChange({
                ...value,
                stops: value.stops.map((s) =>
                  s.id === stop.id ? { ...s, color } : s,
                ),
              })
            }
          />
          <div>
            <Slider
              dir="ltr"
              aria-label={`${t('موقعیت', 'Position')} ${stop.id}`}
              min={0}
              max={100}
              value={[stop.position]}
              disabled={disabled}
              onValueChange={(v) =>
                onChange({
                  ...value,
                  stops: value.stops.map((s) =>
                    s.id === stop.id ? { ...s, position: v[0] ?? 0 } : s,
                  ),
                })
              }
            />
            <output>{stop.position}%</output>
          </div>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            disabled={disabled || value.stops.length <= 2}
            aria-label={t('حذف نقطه', 'Remove stop')}
            onClick={() =>
              onChange({
                ...value,
                stops: value.stops.filter((s) => s.id !== stop.id),
              })
            }
          >
            <Trash2 size={15} />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={() =>
          onChange({
            ...value,
            stops: [
              ...value.stops,
              { id: crypto.randomUUID(), position: 50, color: '#808080' },
            ],
          })
        }
      >
        <Plus size={15} />
        {t('نقطه جدید', 'Add stop')}
      </Button>
      {css && (
        <output dir="ltr" className="tpl-gradient-code">
          {css}
        </output>
      )}
    </div>
  );
}
