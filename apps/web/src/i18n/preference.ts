import { isLocale, languageNames, locales, type Locale } from './registry.ts';
export const languagePreferenceKey = 'vision.languagePreference';
export function matchLanguage(tag: string): Locale | undefined {
  try {
    const l = new Intl.Locale(tag.replaceAll('_', '-'));
    if (l.language === 'zh')
      return l.script === 'Hant' ||
        (!l.script && ['TW', 'HK', 'MO'].includes(l.region ?? ''))
        ? 'zh-Hant'
        : 'zh-Hans';
    if (l.language === 'ckb' || (l.language === 'ku' && l.script === 'Arab'))
      return 'ckb';
    if (l.language === 'kmr' || l.language === 'ku') return 'ku';
    if (l.language === 'no' || l.language === 'nn') return 'nb';
    if (l.language === 'iw') return 'he';
    return isLocale(l.language) ? l.language : undefined;
  } catch {
    return undefined;
  }
}
// Only explicit IANA zone identifiers: UTC offsets cannot identify a language.
const zoneGroups: Partial<Record<Locale, string[]>> = {
  en: [
    'Europe/London',
    'Europe/Dublin',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'America/Toronto',
    'America/Vancouver',
    'Australia/Sydney',
    'Australia/Melbourne',
    'Pacific/Auckland',
  ],
  fa: ['Asia/Tehran'],
  ar: [
    'Asia/Riyadh',
    'Asia/Dubai',
    'Asia/Kuwait',
    'Asia/Qatar',
    'Asia/Bahrain',
    'Asia/Muscat',
    'Asia/Amman',
    'Asia/Baghdad',
    'Asia/Beirut',
    'Africa/Cairo',
    'Africa/Algiers',
    'Africa/Tunis',
    'Africa/Casablanca',
  ],
  tr: ['Europe/Istanbul'],
  ru: [
    'Europe/Moscow',
    'Europe/Samara',
    'Asia/Yekaterinburg',
    'Asia/Novosibirsk',
    'Asia/Vladivostok',
  ],
  de: ['Europe/Berlin', 'Europe/Vienna', 'Europe/Zurich', 'Europe/Busingen'],
  fr: ['Europe/Paris', 'Europe/Brussels', 'Europe/Luxembourg'],
  es: [
    'Europe/Madrid',
    'Atlantic/Canary',
    'America/Mexico_City',
    'America/Bogota',
    'America/Lima',
    'America/Santiago',
    'America/Argentina/Buenos_Aires',
    'America/Buenos_Aires',
    'America/Caracas',
  ],
  pt: [
    'Europe/Lisbon',
    'America/Sao_Paulo',
    'America/Recife',
    'America/Fortaleza',
    'America/Manaus',
    'America/Belem',
    'Atlantic/Madeira',
    'Atlantic/Azores',
  ],
  it: ['Europe/Rome'],
  nl: ['Europe/Amsterdam'],
  sv: ['Europe/Stockholm'],
  da: ['Europe/Copenhagen'],
  nb: ['Europe/Oslo'],
  fi: ['Europe/Helsinki'],
  pl: ['Europe/Warsaw'],
  cs: ['Europe/Prague'],
  ro: ['Europe/Bucharest'],
  uk: ['Europe/Kyiv', 'Europe/Kiev'],
  el: ['Europe/Athens'],
  he: ['Asia/Jerusalem', 'Asia/Tel_Aviv'],
  ja: ['Asia/Tokyo'],
  ko: ['Asia/Seoul'],
  'zh-Hans': [
    'Asia/Shanghai',
    'Asia/Chongqing',
    'Asia/Chungking',
    'Asia/Harbin',
    'Asia/Beijing',
  ],
  'zh-Hant': ['Asia/Taipei', 'Asia/Hong_Kong', 'Asia/Macau', 'Asia/Macao'],
  hi: ['Asia/Kolkata', 'Asia/Calcutta'],
  id: ['Asia/Jakarta', 'Asia/Pontianak', 'Asia/Makassar', 'Asia/Jayapura'],
  vi: ['Asia/Ho_Chi_Minh', 'Asia/Saigon'],
};
export function timeZoneLanguage(zone: string): Locale | undefined {
  return locales.find((l) => zoneGroups[l]?.includes(zone));
}
export function negotiateLanguage(
  preferred: readonly string[],
  zone: string,
  manual?: string,
): Locale {
  if (isLocale(manual)) return manual;
  for (const tag of preferred) {
    const l = matchLanguage(tag);
    if (l) return l;
  }
  return timeZoneLanguage(zone) ?? 'en';
}
export function deviceLanguages() {
  let zone = '';
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {}
  const preferred =
    typeof navigator === 'undefined'
      ? []
      : navigator.languages?.length
        ? navigator.languages
        : [navigator.language];
  return { preferred, zone };
}
export function savedPreference(): Locale | undefined {
  try {
    const value = localStorage.getItem(languagePreferenceKey);
    return isLocale(value) ? value : undefined;
  } catch {
    return undefined;
  }
}
export function savePreference(value: Locale) {
  try {
    localStorage.setItem(languagePreferenceKey, value);
  } catch {
    /* private browsing or blocked storage */
  }
}
export function deviceLanguage(): Locale {
  const { preferred, zone } = deviceLanguages();
  return negotiateLanguage(preferred, zone, savedPreference());
}
export function languageSuggestions(): Locale[] {
  const { preferred, zone } = deviceLanguages();
  return [
    ...new Set(
      [
        savedPreference(),
        ...preferred.map(matchLanguage),
        timeZoneLanguage(zone),
      ].filter(isLocale),
    ),
  ];
}
function normalized(s: string) {
  return s.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase().trim();
}
export function displayLanguage(code: Locale, inLocale: string) {
  try {
    return (
      new Intl.DisplayNames([inLocale], {
        type: 'language',
        fallback: 'none',
      }).of(code) ?? languageNames[code]
    );
  } catch {
    return languageNames[code];
  }
}
const aliases: Partial<Record<Locale, string[]>> = {
  ckb: ['Kurdish', 'Sorani', 'کوردی', 'کردی', 'سورانی'],
  ku: ['Kurdish', 'Kurmanji', 'Kurmancî', 'کوردی', 'کردی', 'کرمانجی'],
  'zh-Hans': ['Chinese', 'Mandarin', 'Simplified Chinese', '中文'],
  'zh-Hant': ['Chinese', 'Traditional Chinese', '中文'],
};
export function searchLanguages(
  query: string,
  current: Locale,
  recommended: readonly Locale[],
) {
  const q = normalized(query);
  const ordered = [...new Set([current, ...recommended, ...locales])];
  return ordered.filter(
    (l) =>
      !q ||
      [
        l,
        languageNames[l],
        displayLanguage(l, 'en'),
        displayLanguage(l, current),
        ...(aliases[l] ?? []),
      ].some((s) => normalized(s).includes(q)),
  );
}
