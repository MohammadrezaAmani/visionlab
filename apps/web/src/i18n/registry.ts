/** A single registry for browser negotiation, routes, static pages and the language picker. */
export const languageNames = {
  en: 'English',
  fa: 'فارسی',
  ar: 'العربية',
  tr: 'Türkçe',
  ru: 'Русский',
  de: 'Deutsch',
  fr: 'Français',
  es: 'Español',
  pt: 'Português',
  it: 'Italiano',
  nl: 'Nederlands',
  sv: 'Svenska',
  da: 'Dansk',
  nb: 'Norsk bokmål',
  fi: 'Suomi',
  pl: 'Polski',
  cs: 'Čeština',
  ro: 'Română',
  uk: 'Українська',
  el: 'Ελληνικά',
  he: 'עברית',
  ja: '日本語',
  ko: '한국어',
  'zh-Hans': '简体中文',
  'zh-Hant': '繁體中文',
  hi: 'हिन्दी',
  id: 'Bahasa Indonesia',
  vi: 'Tiếng Việt',
  ckb: 'کوردیی سۆرانی',
  ku: 'Kurdî (Kurmancî)',
} as const;
export type Locale = keyof typeof languageNames;
export const locales = Object.keys(languageNames) as Locale[];
export const languages = locales.map(
  (code) => [code, languageNames[code]] as const,
);
export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && Object.hasOwn(languageNames, value);
}
export const rtl = (locale: Locale) =>
  ['fa', 'ar', 'he', 'ckb'].includes(locale);
// Google documents ISO 639-1 language codes with optional script subtags.
export const hreflang = (locale: Locale) =>
  locale === 'ckb' ? 'ku-Arab' : locale === 'ku' ? 'ku-Latn' : locale;
// A product-policy flag for future Google ads integration; direct sponsors are separate.
export const googlePublisherLanguage = (locale: Locale) =>
  !['fa', 'ckb', 'ku'].includes(locale);
