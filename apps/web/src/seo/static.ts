import { toolGuide, faqHeading } from './guide.ts';
import { languageNames, hreflang } from '../i18n/registry.ts';
import {
  toolContent,
  pageLabels,
  locales,
  pageCopy,
  publicUrl,
  route,
  rtl,
  scopedPath,
  tools,
  type Locale,
  type Page,
  type Tool,
} from './content.ts';
export const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!,
  );
export const jsonScript = (v: unknown) =>
  JSON.stringify(v).replace(/</g, '\\u003c');
export function metadata(
  locale: Locale,
  page: Page,
  base: string,
  site: string | undefined,
) {
  const url = publicUrl(site, base),
    c = pageCopy(locale, page),
    indexable = page !== 'settings' && page !== '404';
  const absolute = (l: Locale, p: Page) =>
    url ? new URL(route(l, p).slice(1), url).href : undefined;
  const canonical = indexable ? absolute(locale, page) : undefined;
  const alternates = canonical
    ? [
        ...locales.map((l) => ({ lang: hreflang(l), url: absolute(l, page)! })),
        { lang: 'x-default', url: absolute('en', page)! },
      ]
    : [];
  const title = `${c.title} | VisionLab`;
  const tool =
    page === 'object-detection' || page === 'object-counter' ? page : undefined;
  const schema =
    canonical && tools.includes(page as (typeof tools)[number])
      ? {
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: c.title,
          description: c.description,
          url: canonical,
          inLanguage: locale,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'Web browser',
          offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
          isAccessibleForFree: true,
          browserRequirements:
            'JavaScript enabled; supported modern web browser',
          publisher: { '@type': 'Organization', name: 'VisionLab' },
        }
      : undefined;
  return {
    title,
    description: c.description,
    canonical,
    alternates,
    indexable,
    schema,
    image: url
      ? new URL(tool ? `social/${tool}.png` : 'icons/icon-512.png', url).href
      : undefined,
    imageAlt: c.title,
    wideImage: !!tool,
  };
}
function body(locale: Locale, page: Page, base: string) {
  const c = pageCopy(locale, page),
    l = pageLabels(locale),
    g = tools.includes(page as Tool)
      ? toolGuide(locale)[page as Tool]
      : undefined,
    href = (lang: Locale, p: Page) =>
      escapeHtml(scopedPath(base, route(lang, p)));
  return `<main class="vision-page vision-static"><h1>${escapeHtml(g?.heading ?? c.title)}</h1>${g ? `<h2>${escapeHtml(c.heading)}</h2>` : ''}${c.body ? `<p>${escapeHtml(c.body)}</p>` : ''}${c.steps.length ? `<h2>${escapeHtml(l.how)}</h2><ol>${c.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ol>` : ''}${g ? `<section><h2>${escapeHtml(faqHeading(locale))}</h2>${g.questions.map(([q, a]) => `<h3>${escapeHtml(q)}</h3><p>${escapeHtml(a)}</p>`).join('')}</section>` : ''}<nav aria-label="${escapeHtml(l.related)}">${tools.map((p) => `<a href="${href(locale, p)}">${escapeHtml(toolContent(locale)[p].title)}</a>`).join(' · ')} · <a href="${href(locale, 'privacy')}">${escapeHtml(l.privacy)}</a></nav>${page !== '404' ? `<nav aria-label="${escapeHtml(l.language)}">${locales.map((lang) => `<a lang="${lang}" hreflang="${hreflang(lang)}" dir="auto" href="${href(lang, page)}">${escapeHtml(languageNames[lang])}</a>`).join(' · ')}</nav>` : ''}</main>`;
}
// Scoped to the pre-rendered content only. React replaces this subtree on mount.
// It can be painted immediately without an external font or route stylesheet.
const criticalStyle = `<style id="vision-static-style">html:has(#root>.vision-static){background:#141414;color:#f0f0f0}body:has(#root>.vision-static){margin:0}#root>.vision-static{box-sizing:border-box;width:100%;max-width:76rem;margin-inline:auto;padding:clamp(16px,3vw,32px);font:14px/1.6 system-ui,sans-serif;color:var(--text,#f0f0f0);background:var(--page,#141414);overflow-wrap:anywhere}#root>.vision-static h1{font-size:clamp(22px,4vw,28px);line-height:1.25;margin:0 0 16px}#root>.vision-static h2{font-size:18px;margin:18px 0 6px}#root>.vision-static h3{font-size:16px;margin:14px 0 4px}#root>.vision-static p{margin:0 0 10px}#root>.vision-static ol{list-style:decimal;padding-inline-start:24px}#root>.vision-static nav{display:flex;flex-wrap:wrap;gap:8px;margin-block:12px}#root>.vision-static a{color:inherit;text-decoration:underline}</style>`;
export function renderDocument(
  template: string,
  locale: Locale,
  page: Page,
  base: string,
  site: string | undefined,
) {
  const m = metadata(locale, page, base, site),
    e = escapeHtml;
  const head = [
    `<title>${e(m.title)}</title>`,
    `<meta name="description" content="${e(m.description)}">`,
    `<meta name="robots" content="${m.indexable ? 'index, follow, max-image-preview:large' : 'noindex, follow'}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="VisionLab">`,
    `<meta property="og:title" content="${e(m.title)}">`,
    `<meta property="og:description" content="${e(m.description)}">`,
    `<meta name="twitter:card" content="${m.wideImage ? 'summary_large_image' : 'summary'}">`,
    `<meta name="twitter:title" content="${e(m.title)}">`,
    `<meta name="twitter:description" content="${e(m.description)}">`,
    ...(m.canonical
      ? [
          `<link rel="canonical" href="${e(m.canonical)}">`,
          `<meta property="og:url" content="${e(m.canonical)}">`,
        ]
      : []),
    ...m.alternates.map(
      (a) => `<link rel="alternate" hreflang="${a.lang}" href="${e(a.url)}">`,
    ),
    ...(m.image
      ? [
          `<meta property="og:image" content="${e(m.image)}">`,
          `<meta name="twitter:image" content="${e(m.image)}">`,
          `<meta property="og:image:alt" content="${e(m.imageAlt)}">`,
          `<meta name="twitter:image:alt" content="${e(m.imageAlt)}">`,
          ...(m.wideImage
            ? [
                '<meta property="og:image:width" content="1200">',
                '<meta property="og:image:height" content="630">',
              ]
            : []),
        ]
      : []),
    ...(m.schema
      ? [
          `<script type="application/ld+json" id="vision-schema">${jsonScript(m.schema)}</script>`,
        ]
      : []),
  ].join('\n');
  return template
    .replace(
      /<html\b[^>]*>/,
      `<html lang="${locale}" dir="${rtl(locale) ? 'rtl' : 'ltr'}">`,
    )
    .replace(/<title>[\s\S]*?<\/title>/, '')
    .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/, '')
    .replace('</head>', `${head}\n${criticalStyle}\n</head>`)
    .replace(
      '<div id="root"></div>',
      `<div id="root">${body(locale, page, base)}</div>`,
    );
}
export function sitemap(base: string, site: string) {
  const url = publicUrl(site, base)!;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${locales
    .flatMap((l) =>
      [...tools, 'privacy' as const].map(
        (p) =>
          `<url><loc>${escapeHtml(new URL(route(l, p).slice(1), url).href)}</loc>${metadata(
            l,
            p,
            base,
            site,
          )
            .alternates.map(
              (a) =>
                `<xhtml:link rel="alternate" hreflang="${a.lang}" href="${escapeHtml(a.url)}"/>`,
            )
            .join('')}</url>`,
      ),
    )
    .join('\n')}</urlset>\n`;
}
