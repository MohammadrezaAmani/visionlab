export const baseThemes = [
  'dark',
  'light',
  'mint',
  'oled',
  'ocean',
  'emerald',
  'violet',
  'graphite',
  'paper',
  'ice',
  'rose',
  'lavender',
  'amber',
  'copper',
  'navy',
  'forest',
  'plum',
  'contrast',
] as const;
export type BaseTheme = (typeof baseThemes)[number];
export const themeColors = [
  'page',
  'surface',
  'surface-2',
  'surface-3',
  'border',
  'text',
  'muted',
  'accent',
  'accent-hover',
  'accent-fg',
] as const;
export type ThemeColor = (typeof themeColors)[number];
export type ThemeTokens = Record<ThemeColor, string> & {
  radius: number;
  controlRadius: number;
};
export type CustomTheme = {
  id: string;
  name: string;
  base: BaseTheme;
  tokens: ThemeTokens;
};
export type ThemeLibrary = {
  version: 1;
  themes: CustomTheme[];
  active: Partial<Record<BaseTheme, string>>;
};
export const emptyThemes = (): ThemeLibrary => ({
  version: 1,
  themes: [],
  active: {},
});
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
export const isBaseTheme = (v: unknown): v is BaseTheme =>
  typeof v === 'string' && baseThemes.includes(v as BaseTheme);
export function opaqueHex(v: unknown): string {
  if (typeof v !== 'string' || !/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(v))
    throw new Error('Expected an opaque HEX color');
  const s = v.toLowerCase();
  return s.length === 4
    ? '#' +
        s
          .slice(1)
          .split('')
          .map((c) => c + c)
          .join('')
    : s;
}
export function decodeTokens(raw: unknown): ThemeTokens {
  if (!record(raw)) throw new Error('Invalid theme tokens');
  const entries = themeColors.map((k) => [k, opaqueHex(raw[k])] as const);
  for (const k of ['radius', 'controlRadius'] as const)
    if (
      typeof raw[k] !== 'number' ||
      !Number.isInteger(raw[k]) ||
      raw[k] < 0 ||
      raw[k] > 32
    )
      throw new Error(`Invalid ${k}`);
  return {
    ...Object.fromEntries(entries),
    radius: raw.radius,
    controlRadius: raw.controlRadius,
  } as ThemeTokens;
}
export function decodeTheme(raw: unknown): CustomTheme {
  if (
    !record(raw) ||
    typeof raw.id !== 'string' ||
    !raw.id.trim() ||
    typeof raw.name !== 'string' ||
    !raw.name.trim() ||
    !isBaseTheme(raw.base)
  )
    throw new Error('Invalid custom theme');
  return {
    id: raw.id,
    name: raw.name.trim(),
    base: raw.base,
    tokens: decodeTokens(raw.tokens),
  };
}
export function decodeThemeLibrary(raw: unknown): ThemeLibrary {
  if (
    !record(raw) ||
    raw.version !== 1 ||
    !Array.isArray(raw.themes) ||
    !record(raw.active)
  )
    throw new Error('Invalid theme library');
  const themes = raw.themes.map(decodeTheme),
    ids = new Set(themes.map((t) => t.id));
  if (ids.size !== themes.length) throw new Error('Duplicate theme identifier');
  const active: ThemeLibrary['active'] = {};
  for (const base of baseThemes) {
    const id = raw.active[base];
    if (id !== undefined) {
      if (
        typeof id !== 'string' ||
        !themes.some((t) => t.id === id && t.base === base)
      )
        throw new Error('Invalid active theme');
      active[base] = id;
    }
  }
  return { version: 1, themes, active };
}
export function putTheme(
  library: ThemeLibrary,
  raw: CustomTheme,
  activate = false,
): ThemeLibrary {
  const theme = decodeTheme(raw),
    previous = library.themes.find((t) => t.id === theme.id);
  if (previous && previous.base !== theme.base)
    throw new Error('Cannot change the base of a saved theme');
  const themes = previous
    ? library.themes.map((t) => (t.id === theme.id ? theme : t))
    : [...library.themes, theme];
  return {
    version: 1,
    themes,
    active: activate
      ? { ...library.active, [theme.base]: theme.id }
      : library.active,
  };
}
export function activateTheme(
  library: ThemeLibrary,
  base: BaseTheme,
  id?: string,
): ThemeLibrary {
  if (
    id !== undefined &&
    !library.themes.some((t) => t.base === base && t.id === id)
  )
    throw new Error('Theme does not belong to this base');
  const active = { ...library.active };
  if (id === undefined) delete active[base];
  else active[base] = id;
  return { ...library, active };
}
export function deleteTheme(library: ThemeLibrary, id: string): ThemeLibrary {
  const theme = library.themes.find((t) => t.id === id);
  if (!theme) return library;
  const next =
    library.active[theme.base] === id
      ? activateTheme(library, theme.base)
      : library;
  return { ...next, themes: next.themes.filter((t) => t.id !== id) };
}
export function activeTheme(library: ThemeLibrary, base: BaseTheme) {
  return library.themes.find(
    (t) => t.base === base && t.id === library.active[base],
  );
}
export const themeStyleKeys = [
  ...themeColors.map((k) => `--${k}`),
  '--radius',
  '--tpl-control-radius',
  '--header',
  '--accent-rgb',
  '--tpl-control-bg',
  '--tpl-control-border',
  '--tpl-control-focus',
  'color-scheme',
];
function rgb(hex: string) {
  return opaqueHex(hex)
    .slice(1)
    .match(/../g)!
    .map((c) => parseInt(c, 16));
}
export function themeStyle(tokens: ThemeTokens): Record<string, string> {
  const t = decodeTokens(tokens);
  return {
    ...Object.fromEntries(themeColors.map((k) => [`--${k}`, t[k]])),
    '--radius': `${t.radius}px`,
    '--tpl-control-radius': `${t.controlRadius}px`,
    '--header': `rgba(${rgb(t.page).join(', ')}, 0.96)`,
    '--accent-rgb': rgb(t.accent).join(', '),
    '--tpl-control-bg': t['surface-2'],
    '--tpl-control-border': t.border,
    '--tpl-control-focus': `color-mix(in srgb, ${t.accent} 70%, ${t.border})`,
    'color-scheme': luminance(t.page) > 0.4 ? 'light' : 'dark',
  };
}
export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
export function themeContrast(tokens: ThemeTokens) {
  const ratio = (a: string, b: string) => {
    const x = luminance(a),
      y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  return [
    { pair: 'text/page', ratio: ratio(tokens.text, tokens.page) },
    { pair: 'text/surface', ratio: ratio(tokens.text, tokens.surface) },
    { pair: 'muted/surface', ratio: ratio(tokens.muted, tokens.surface) },
    {
      pair: 'accent-fg/accent',
      ratio: ratio(tokens['accent-fg'], tokens.accent),
    },
  ];
}

// Complete semantic palettes shared by the live provider and preview cards.
const palette = (colors: string): ThemeTokens =>
  decodeTokens({
    ...Object.fromEntries(
      themeColors.map((k, i) => [k, `#${colors.split(' ')[i]}`]),
    ),
    radius: 16,
    controlRadius: 10,
  });
export const builtInThemes: Record<BaseTheme, ThemeTokens> = {
  dark: palette(
    '141414 1d1d1d 252525 333333 383838 f0f0f0 a9a9a9 dedede f0f0f0 171717',
  ),
  light: palette(
    'f5f5f5 ffffff eeeeee e3e3e3 d5d5d5 202020 666666 333333 191919 ffffff',
  ),
  mint: palette(
    'f2faf7 ffffff e7f5ee d7ebe1 cbe1d5 18352a 45685a 067457 045d46 ffffff',
  ),
  oled: palette(
    '000000 0c0c0c 171717 242424 333333 f5f5f5 aaaaaa dedede ffffff 111111',
  ),
  ocean: palette(
    '071525 0c2036 163047 1b3b58 31516a f6fcff 9ebbcf 63d2fb 37bce9 062235',
  ),
  emerald: palette(
    '06140f 0e2019 193329 244438 36594a f2fff8 a1bcad 4de6a5 32cb88 041b0e',
  ),
  violet: palette(
    '110d1d 1d1730 2b2242 3c3057 4c4067 fbf8ff b5a9cb c3a1ff aa86ee 120a24',
  ),
  graphite: palette(
    '222222 2d2d2d 383838 464646 555555 f7f7f7 bcbcbc e8e8e8 ffffff 202020',
  ),
  paper: palette(
    'fffdf7 ffffff f4efe2 eae1d0 d7cdbb 332a20 6b5b47 785128 5f3f1d ffffff',
  ),
  ice: palette(
    'f0f6ff ffffff e5eefb d6e4f5 c3d3e9 182c46 465e7a 2356a6 1b4382 ffffff',
  ),
  rose: palette(
    'fff4f6 ffffff fbe5eb f4d5df e6bdca 442133 7c4b61 a52959 852047 ffffff',
  ),
  lavender: palette(
    'f8f5ff ffffff ede7fb e4daf5 d6c7eb 302348 68567f 6840ae 56318e ffffff',
  ),
  amber: palette(
    '1d1408 2b1e0e 392a16 4b361b 68502e fff4dc d7b98b ffc46b e9a34a 271704',
  ),
  copper: palette(
    '201411 30201b 402b24 52372d 735045 fff4eb d7b5a6 ffa885 ec8b64 2b130b',
  ),
  navy: palette(
    '101426 191f36 252d49 323d5b 455371 f0f4ff aebbd9 9eafff 8096f0 141c3b',
  ),
  forest: palette(
    '151b10 222b19 303c23 404d2e 566442 f5f8e8 bfcda5 b9dd83 9cbe69 17240a',
  ),
  plum: palette(
    '21121e 301a2d 40243b 52304c 704163 fff0fa d7b4d0 f0a9df dc8bc9 2f1227',
  ),
  contrast: palette(
    '000000 080808 181818 282828 929292 ffffff e0e0e0 ffff00 e8e800 000000',
  ),
};
export const isLightTheme = (base: BaseTheme) =>
  luminance(builtInThemes[base].page) > 0.4;
