import { route } from '../seo/content.ts';
import type { Locale } from './registry.ts';
export function landingLanguagePath(
  pathname: string,
  base: string,
  preferred: Locale,
): string | undefined {
  if (
    preferred === 'en' ||
    (pathname !== base && pathname !== base + 'index.html')
  )
    return undefined;
  return base + route(preferred, 'object-detection').slice(1);
}
