import { useEffect } from 'react';
import { metadata, jsonScript } from './static';
import type { Locale, Page } from './content';
export function Head({ locale, page }: { locale: Locale; page: Page }) {
  useEffect(() => {
    const base = import.meta.env.BASE_URL;
    const m = metadata(
      locale,
      page,
      base,
      import.meta.env.VITE_SITE_URL || undefined,
    );
    document.title = m.title;
    const head = document.head;
    const selectors = [
      'meta[name="description"]',
      'meta[name="robots"]',
      'meta[property^="og:"]',
      'meta[name^="twitter:"]',
      'link[rel="canonical"]',
      'link[rel="alternate"][hreflang]',
      '#vision-schema',
    ];
    head.querySelectorAll(selectors.join(',')).forEach((n) => n.remove());
    const add = (tag: string, attrs: Record<string, string>, text?: string) => {
      const node = document.createElement(tag);
      Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
      if (text) node.textContent = text;
      head.append(node);
    };
    const meta = (key: string, value: string, property = false) =>
      add('meta', { [property ? 'property' : 'name']: key, content: value });
    meta('description', m.description);
    meta(
      'robots',
      m.indexable
        ? 'index, follow, max-image-preview:large'
        : 'noindex, follow',
    );
    meta('og:type', 'website', true);
    meta('og:site_name', 'VisionLab', true);
    meta('og:title', m.title, true);
    meta('og:description', m.description, true);
    meta('twitter:card', m.wideImage ? 'summary_large_image' : 'summary');
    meta('twitter:title', m.title);
    meta('twitter:description', m.description);
    if (m.canonical) {
      add('link', { rel: 'canonical', href: m.canonical });
      meta('og:url', m.canonical, true);
    }
    for (const a of m.alternates)
      add('link', { rel: 'alternate', hreflang: a.lang, href: a.url });
    if (m.image) {
      meta('og:image', m.image, true);
      meta('twitter:image', m.image);
      meta('og:image:alt', m.imageAlt, true);
      meta('twitter:image:alt', m.imageAlt);
      if (m.wideImage) {
        meta('og:image:width', '1200', true);
        meta('og:image:height', '630', true);
      }
    }
    if (m.schema)
      add(
        'script',
        { id: 'vision-schema', type: 'application/ld+json' },
        jsonScript(m.schema),
      );
  }, [locale, page]);
  return null;
}
