import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { languages, locales, type Locale } from '../i18n/registry';
import { baseLocales, isBaseLocale, type LanguagePack } from '../i18n/pack';
import { registerLocale } from '../i18n/register';
import { deviceLanguage } from '../i18n/preference';
export { languages };
export type Language = Locale;
import { rows } from '../i18n/base-translations';
export type { Key } from '../i18n/base-translations';
const resources = Object.fromEntries(
  baseLocales.map((lang, i) => [
    lang,
    {
      translation: Object.fromEntries(
        Object.entries(rows).map(([key, values]) => [key, values[i]]),
      ),
    },
  ]),
);
export function storedLanguage(): Language {
  return deviceLanguage();
}
export const i18n = i18next.createInstance();
const initialized = i18n.use(initReactI18next).init({
  lng: 'en',
  fallbackLng: 'en',
  supportedLngs: locales,
  load: 'currentOnly',
  resources,
  interpolation: { escapeValue: false },
  initImmediate: false,
});
// Vite emits one independently cacheable chunk per added locale. The server-only
// registry is never imported here, so loading Japanese does not fetch Chinese etc.
const imports = import.meta.glob<LanguagePack>('../i18n/data/*.ts', {
  import: 'default',
});
const pending = new Map<Language, Promise<void>>();
export async function prepareLanguage(language: Language): Promise<void> {
  await initialized;
  if (isBaseLocale(language) || i18n.hasResourceBundle(language, 'translation'))
    return;
  const existing = pending.get(language);
  if (existing) return existing;
  const load = imports[`../i18n/data/${language}.ts`];
  if (!load) throw new Error(`Language pack unavailable: ${language}`);
  const request = load().then((pack) => {
    registerLocale(language, pack);
    i18n.addResourceBundle(
      language,
      'translation',
      pack.translation,
      true,
      true,
    );
  });
  pending.set(language, request);
  try {
    await request;
  } finally {
    pending.delete(language);
  }
}
