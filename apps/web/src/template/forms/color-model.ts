export type RGBA = { r: number; g: number; b: number; a: number };
export type HSV = { h: number; s: number; v: number };
export type HSL = { h: number; s: number; l: number };
const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));
const hue = (h: number) => ((h % 360) + 360) % 360;
export function parseHex(value: string): RGBA | undefined {
  const m = /^#([a-f\d]{3}|[a-f\d]{4}|[a-f\d]{6}|[a-f\d]{8})$/i.exec(value);
  if (!m) return;
  const raw = m[1]!,
    hex = raw.length < 5 ? [...raw].map((c) => c + c).join('') : raw;
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16),
    a: hex.length === 8 ? parseInt(hex.slice(6), 16) / 255 : 1,
  };
}
export function toHex(c: RGBA): string {
  const byte = (n: number) =>
    Math.round(clamp(n, 0, 255))
      .toString(16)
      .padStart(2, '0');
  return `#${byte(c.r)}${byte(c.g)}${byte(c.b)}${c.a < 1 ? byte(c.a * 255) : ''}`;
}
export function toHSV(c: RGBA): HSV {
  const r = c.r / 255,
    g = c.g / 255,
    b = c.b / 255,
    max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    d = max - min;
  const h =
    d === 0
      ? 0
      : max === r
        ? 60 * ((g - b) / d)
        : max === g
          ? 60 * ((b - r) / d + 2)
          : 60 * ((r - g) / d + 4);
  return { h: hue(h), s: max === 0 ? 0 : (d / max) * 100, v: max * 100 };
}
export function toHSL(c: RGBA): HSL {
  const hsv = toHSV(c),
    v = hsv.v / 100,
    s = hsv.s / 100,
    l = v * (1 - s / 2);
  return {
    h: hsv.h,
    s: l === 0 || l === 1 ? 0 : ((v - l) / Math.min(l, 1 - l)) * 100,
    l: l * 100,
  };
}
export function fromHSV(c: HSV, a = 1): RGBA {
  const h = hue(c.h),
    s = clamp(c.s, 0, 100) / 100,
    v = clamp(c.v, 0, 100) / 100,
    chroma = v * s,
    x = chroma * (1 - Math.abs(((h / 60) % 2) - 1)),
    m = v - chroma;
  const [r, g, b] =
    h < 60
      ? [chroma, x, 0]
      : h < 120
        ? [x, chroma, 0]
        : h < 180
          ? [0, chroma, x]
          : h < 240
            ? [0, x, chroma]
            : h < 300
              ? [x, 0, chroma]
              : [chroma, 0, x];
  return {
    r: (r! + m) * 255,
    g: (g! + m) * 255,
    b: (b! + m) * 255,
    a: clamp(a, 0, 1),
  };
}
export function fromHSL(c: HSL, a = 1): RGBA {
  const s = clamp(c.s, 0, 100) / 100,
    l = clamp(c.l, 0, 100) / 100,
    v = l + s * Math.min(l, 1 - l);
  return fromHSV({ h: c.h, s: v ? 2 * (1 - l / v) * 100 : 0, v: v * 100 }, a);
}
export type GradientKind = 'linear' | 'radial' | 'conic';
export type Gradient = {
  kind?: GradientKind;
  angle: number;
  stops: { id: string; position: number; color: string }[];
};
export function validGradient(value: unknown): value is Gradient {
  if (!value || typeof value !== 'object') return false;
  const g = value as Gradient;
  return (
    (g.kind === undefined ||
      g.kind === 'linear' ||
      g.kind === 'radial' ||
      g.kind === 'conic') &&
    Number.isFinite(g.angle) &&
    Array.isArray(g.stops) &&
    g.stops.length >= 2 &&
    new Set(g.stops.map((s) => s?.id)).size === g.stops.length &&
    g.stops.every(
      (s) =>
        !!s &&
        typeof s.id === 'string' &&
        typeof s.color === 'string' &&
        !!parseHex(s.color) &&
        Number.isFinite(s.position) &&
        s.position >= 0 &&
        s.position <= 100,
    )
  );
}
export function gradientCSS(g: Gradient): string | undefined {
  if (!validGradient(g)) return;
  const stops = [...g.stops]
    .sort((a, b) => a.position - b.position)
    .map((s) => `${s.color} ${s.position}%`)
    .join(', ');
  return g.kind === 'radial'
    ? `radial-gradient(circle, ${stops})`
    : g.kind === 'conic'
      ? `conic-gradient(from ${hue(g.angle)}deg, ${stops})`
      : `linear-gradient(${hue(g.angle)}deg, ${stops})`;
}
export type CMYK = { c: number; m: number; y: number; k: number };
export function toCMYK(c: RGBA): CMYK {
  const r = c.r / 255,
    g = c.g / 255,
    b = c.b / 255,
    k = 1 - Math.max(r, g, b);
  return k === 1
    ? { c: 0, m: 0, y: 0, k: 100 }
    : {
        c: ((1 - r - k) / (1 - k)) * 100,
        m: ((1 - g - k) / (1 - k)) * 100,
        y: ((1 - b - k) / (1 - k)) * 100,
        k: k * 100,
      };
}
export function fromCMYK(c: CMYK, a = 1): RGBA {
  const k = 1 - clamp(c.k, 0, 100) / 100;
  return {
    r: 255 * (1 - clamp(c.c, 0, 100) / 100) * k,
    g: 255 * (1 - clamp(c.m, 0, 100) / 100) * k,
    b: 255 * (1 - clamp(c.y, 0, 100) / 100) * k,
    a: clamp(a, 0, 1),
  };
}
const linear = (n: number) => {
  const x = clamp(n, 0, 255) / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
};
const srgb = (n: number) =>
  255 * (n <= 0.0031308 ? 12.92 * n : 1.055 * n ** (1 / 2.4) - 0.055);
export type OKLab = { l: number; a: number; b: number };
export type OKLCH = { l: number; c: number; h: number };
export function toOKLab(color: RGBA): OKLab {
  const r = linear(color.r),
    g = linear(color.g),
    b = linear(color.b),
    l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}
export function toOKLCH(color: RGBA): OKLCH {
  const { l, a, b } = toOKLab(color),
    c = Math.hypot(a, b);
  return { l, c, h: c < 1e-7 ? 0 : hue((Math.atan2(b, a) * 180) / Math.PI) };
}
/** Converts to sRGB. Out of gamut channels are explicitly clipped, and reported to the caller. */
export function fromOKLab(
  color: OKLab,
  alpha = 1,
): { color: RGBA; clipped: boolean } {
  const { l, a, b } = color,
    L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3,
    M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3,
    S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const r = 4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    g = -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    blue = -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S;
  return {
    color: {
      r: clamp(srgb(r), 0, 255),
      g: clamp(srgb(g), 0, 255),
      b: clamp(srgb(blue), 0, 255),
      a: clamp(alpha, 0, 1),
    },
    clipped: [r, g, blue].some((v) => v < -1e-6 || v > 1 + 1e-6),
  };
}
export function fromOKLCH(color: OKLCH, alpha = 1) {
  const theta = (color.h * Math.PI) / 180;
  return fromOKLab(
    { l: color.l, a: color.c * Math.cos(theta), b: color.c * Math.sin(theta) },
    alpha,
  );
}
export function composite(f: RGBA, b: RGBA): RGBA {
  const a = f.a + b.a * (1 - f.a);
  return a
    ? {
        r: (f.r * f.a + b.r * b.a * (1 - f.a)) / a,
        g: (f.g * f.a + b.g * b.a * (1 - f.a)) / a,
        b: (f.b * f.a + b.b * b.a * (1 - f.a)) / a,
        a,
      }
    : { r: 0, g: 0, b: 0, a: 0 };
}
export function contrastRatio(
  foreground: RGBA,
  background: RGBA,
): number | undefined {
  if (background.a !== 1) return;
  const f = composite(foreground, background);
  const luminance = (c: RGBA) =>
    0.2126 * linear(c.r) + 0.7152 * linear(c.g) + 0.0722 * linear(c.b);
  const a = luminance(f),
    b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
export function colorHarmony(
  color: RGBA,
  kind: 'complementary' | 'analogous' | 'triadic',
): string[] {
  const hsl = toHSL(color),
    offsets =
      kind === 'complementary'
        ? [0, 180]
        : kind === 'analogous'
          ? [-30, 0, 30]
          : [0, 120, 240];
  return offsets.map((offset) =>
    toHex(fromHSL({ ...hsl, h: hsl.h + offset }, color.a)),
  );
}
export type ColorPalette = { recent: string[]; saved: string[] };
export function decodePalette(value: unknown): ColorPalette {
  const item =
    value && typeof value === 'object' ? (value as Partial<ColorPalette>) : {};
  const clean = (v: unknown) =>
    Array.isArray(v)
      ? [
          ...new Set(
            v
              .filter(
                (s): s is string => typeof s === 'string' && !!parseHex(s),
              )
              .map((s) => toHex(parseHex(s)!)),
          ),
        ]
      : [];
  return { recent: clean(item.recent).slice(0, 12), saved: clean(item.saved) };
}
export function rememberColor(
  palette: ColorPalette,
  value: string,
): ColorPalette {
  const c = parseHex(value);
  if (!c) return palette;
  const hex = toHex(c);
  return {
    ...palette,
    recent: [hex, ...palette.recent.filter((v) => v !== hex)].slice(0, 12),
  };
}
