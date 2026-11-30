import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  baseThemes,
  builtInThemes,
  isLightTheme,
  themeColors,
  activateTheme,
  activeTheme,
  decodeTheme,
  decodeThemeLibrary,
  deleteTheme,
  emptyThemes,
  putTheme,
  themeContrast,
  themeStyle,
  type CustomTheme,
} from './theme-model.ts';
const theme: CustomTheme = {
  id: 'one',
  name: 'Custom',
  base: 'dark',
  tokens: {
    page: '#000',
    surface: '#111',
    'surface-2': '#222',
    'surface-3': '#333',
    border: '#444',
    text: '#fff',
    muted: '#aaa',
    accent: '#fff',
    'accent-hover': '#ccc',
    'accent-fg': '#000',
    radius: 12,
    controlRadius: 8,
  },
};
test('theme lifecycle persists independent active presets per base and resets on deletion', () => {
  const light = { ...theme, id: 'two', base: 'light' as const };
  let lib = putTheme(putTheme(emptyThemes(), theme, true), light, true);
  lib = decodeThemeLibrary(JSON.parse(JSON.stringify(lib)));
  assert.equal(activeTheme(lib, 'dark')?.id, 'one');
  assert.equal(activeTheme(lib, 'light')?.id, 'two');
  assert.throws(() => activateTheme(lib, 'dark', 'two'));
  assert.throws(() => putTheme(lib, { ...theme, base: 'light' }));
  lib = deleteTheme(lib, 'one');
  assert.equal(activeTheme(lib, 'dark'), undefined);
  assert.equal(activeTheme(lib, 'light')?.id, 'two');
  assert.equal(activeTheme(activateTheme(lib, 'light'), 'light'), undefined);
});
test('theme import validates tokens, rejects injection, derives related CSS and checks contrast', () => {
  assert.equal(decodeTheme(theme).tokens.page, '#000000');
  assert.equal(themeStyle(theme.tokens)['--accent-rgb'], '255, 255, 255');
  assert.equal(themeStyle(theme.tokens)['--tpl-control-radius'], '8px');
  assert.equal(themeContrast(theme.tokens)[0]?.ratio, 21);
  for (const value of [
    'red',
    'url(https://invalid)',
    'var(--page)',
    '#ffffff80',
  ])
    assert.throws(() =>
      decodeTheme({ ...theme, tokens: { ...theme.tokens, page: value } }),
    );
  assert.throws(() =>
    decodeTheme({ ...theme, tokens: { ...theme.tokens, radius: 99 } }),
  );
  assert.throws(() =>
    decodeThemeLibrary({ version: 1, themes: [theme, theme], active: {} }),
  );
  assert.throws(() =>
    decodeThemeLibrary({
      version: 1,
      themes: [theme],
      active: { light: 'one' },
    }),
  );
});

test('all built-in palettes are distinct, complete and meet primary AA text contrast', () => {
  assert.equal(baseThemes.length, 18);
  const keys = new Set<string>();
  for (const base of baseThemes) {
    const tokens = builtInThemes[base];
    assert.ok(tokens);
    for (const k of themeColors) assert.match(tokens[k], /^#[0-9a-f]{6}$/);
    keys.add(JSON.stringify(tokens));
    for (const c of themeContrast(tokens))
      assert.ok(c.ratio >= 4.5, `${base}: ${c.pair} ${c.ratio}`);
    assert.equal(
      themeStyle(tokens)['color-scheme'],
      isLightTheme(base) ? 'light' : 'dark',
    );
  }
  assert.equal(keys.size, baseThemes.length);
});
test('each new palette can persist and restore a custom theme', () => {
  for (const base of baseThemes) {
    const custom = { ...theme, base, tokens: builtInThemes[base] };
    const lib = decodeThemeLibrary(
      JSON.parse(JSON.stringify(putTheme(emptyThemes(), custom, true))),
    );
    assert.equal(activeTheme(lib, base)?.base, base);
  }
});
