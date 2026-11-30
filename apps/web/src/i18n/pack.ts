import type { Locale } from './registry.ts';
import type { Copy, PageLabels, DetectorTool } from '../seo/content.ts';
import type { Guide } from '../seo/guide.ts';
export type AddedLocale = Exclude<Locale, 'en' | 'fa' | 'ar' | 'tr' | 'ru'>;
export type LanguagePack = {
  translation: Record<string, string>;
  content: Record<DetectorTool, Copy>;
  labels: PageLabels;
  guide: Record<DetectorTool, Guide>;
  faq: string;
};
export const baseLocales = ['en', 'fa', 'ar', 'tr', 'ru'] as const;
export const isBaseLocale = (l: Locale): l is (typeof baseLocales)[number] =>
  baseLocales.some((x) => x === l);
