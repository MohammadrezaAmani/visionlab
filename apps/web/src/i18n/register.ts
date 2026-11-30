import { photoContent, photoGuide } from '../seo/photo-content.ts';
import { content, labels } from '../seo/content.ts';
import { guide, questionsHeading } from '../seo/guide.ts';
import type { AddedLocale, LanguagePack } from './pack.ts';
export function registerLocale(locale: AddedLocale, pack: LanguagePack) {
  content[locale] = {
    ...pack.content,
    'photo-organizer': photoContent(locale, pack.translation),
  };
  labels[locale] = pack.labels;
  guide[locale] = {
    ...pack.guide,
    'photo-organizer': photoGuide(locale, pack.translation),
  };
  questionsHeading[locale] = pack.faq;
}
