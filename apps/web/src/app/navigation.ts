import { route, type Page } from '../seo/content.ts';
import type { Key } from '../i18n/base-translations.ts';

// One list for the sidebar, mobile navigation and both search boxes.
export const navigation = [
  { page: 'object-detection', key: 'detection', mobileKey: 'detectionShort' },
  { page: 'object-counter', key: 'counter', mobileKey: 'counterShort' },
  { page: 'photo-organizer', key: 'photoOrganizer', mobileKey: 'photoLibrary' },
  { page: 'settings', key: 'settings', mobileKey: 'settings' },
] as const satisfies readonly {
  page: Exclude<Page, 'privacy' | '404'>;
  key: Key;
  mobileKey: Key;
}[];
export const navigationItems = navigation.map((item) => ({
  ...item,
  path: route('en', item.page),
}));
