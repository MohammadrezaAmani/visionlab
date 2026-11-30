import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const base = process.env.VITE_BASE_PATH;
if (!base || !base.startsWith('/') || !base.endsWith('/')) {
  throw new Error(`Invalid VITE_BASE_PATH: ${base}`);
}

const dist = resolve('apps/web/dist');
const html = readFileSync(resolve(dist, 'index.html'), 'utf8');
const manifest = JSON.parse(
  readFileSync(resolve(dist, 'manifest.webmanifest'), 'utf8'),
);
const references = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
  .map((match) => match[1])
  .filter((value) => value && !/^(?:https?:|data:|#)/i.test(value));

for (const reference of references) {
  const pathname = new URL(reference, `https://pages.invalid${base}`).pathname;
  if (!pathname.startsWith(base)) {
    throw new Error(
      `Asset escaped GitHub Pages base path: ${reference} -> ${pathname}`,
    );
  }
}

if (
  manifest.scope !== base ||
  manifest.id !== base ||
  typeof manifest.start_url !== 'string' ||
  !manifest.start_url.startsWith(base)
) {
  throw new Error(`PWA manifest is not scoped to ${base}`);
}

for (const icon of manifest.icons ?? []) {
  if (typeof icon.src !== 'string' || !icon.src.startsWith(base)) {
    throw new Error(`PWA icon escaped GitHub Pages base path: ${icon.src}`);
  }
}
for (const shortcut of manifest.shortcuts ?? []) {
  if (typeof shortcut.url !== 'string' || !shortcut.url.startsWith(base)) {
    throw new Error(
      `PWA shortcut escaped GitHub Pages base path: ${shortcut.url}`,
    );
  }
}

const serviceWorker = readFileSync(resolve(dist, 'sw.js'), 'utf8');
if (!serviceWorker.includes('new URL(path,self.registration.scope)')) {
  throw new Error(
    'Service worker assets are not resolved relative to its registration scope',
  );
}

console.log(
  `Verified ${references.length} HTML references and PWA manifest under ${base}`,
);

// Verify emitted HTML, not just source templates. All indexable URLs must resolve
// to real files under the deployed base, with reciprocal language alternatives.
const site = process.env.VITE_SITE_URL;
if (
  !site ||
  new URL(site).pathname !== base ||
  new URL(site).protocol !== 'https:'
)
  throw new Error('Missing or invalid VITE_SITE_URL');
import { locales, hreflang } from '../apps/web/src/i18n/registry.ts';
const tools = [
  'object-detection',
  'object-counter',
  'photo-organizer',
  'privacy',
];
const relative = (locale, page) =>
  `${locale === 'en' ? '' : locale + '/'}${page}/`;
const expected = new Set();
for (const locale of locales)
  for (const page of [...tools, 'settings']) {
    const rel = relative(locale, page);
    const doc = readFileSync(resolve(dist, rel, 'index.html'), 'utf8');
    if (!doc.includes(`<html lang="${locale}"`) || !/<h1>[^<]+<\/h1>/.test(doc))
      throw new Error(`Missing static content: ${rel}`);
    if (
      (doc.match(/<title>/g) || []).length !== 1 ||
      (doc.match(/name="description"/g) || []).length !== 1
    )
      throw new Error(`Duplicate metadata: ${rel}`);
    if (page === 'settings') {
      if (!doc.includes('name="robots" content="noindex, follow"'))
        throw new Error(`Settings should be noindex: ${rel}`);
      continue;
    }
    // Audit all emitted localized documents, not only the root entry point.
    for (const match of doc.matchAll(/(?:src|href)="([^"]+)"/g)) {
      const ref = match[1];
      if (!ref || /^(?:https?:|data:|#)/i.test(ref)) continue;
      const pathname = new URL(ref, new URL(rel, site)).pathname;
      if (!pathname.startsWith(base))
        throw new Error(`Escaped base on ${rel}: ${ref}`);
      const file = pathname.slice(base.length);
      if (
        !existsSync(
          resolve(dist, file.endsWith('/') ? file + 'index.html' : file),
        )
      )
        throw new Error(`Broken local reference on ${rel}: ${ref}`);
    }
    if (page === 'object-detection' || page === 'object-counter') {
      if (
        !doc.includes('name="twitter:card" content="summary_large_image"') ||
        !doc.includes('<h3>')
      )
        throw new Error(`Missing tool guide/social card: ${rel}`);
      const image = readFileSync(resolve(dist, 'social', page + '.png'));
      if (image.readUInt32BE(16) !== 1200 || image.readUInt32BE(20) !== 630)
        throw new Error(`Invalid social preview: ${rel}`);
    }
    if (page === 'photo-organizer') {
      if (
        !doc.includes('name="twitter:card" content="summary"') ||
        !doc.includes(
          `property="og:image" content="${new URL('icons/icon-512.png', site).href}"`,
        ) ||
        !existsSync(resolve(dist, 'icons/icon-512.png'))
      )
        throw new Error(`Missing photo organizer social preview: ${rel}`);
    }
    const canonical = new URL(rel, site).href;
    expected.add(canonical);
    if (!doc.includes(`rel="canonical" href="${canonical}"`))
      throw new Error(`Incorrect canonical: ${rel}`);
    for (const alt of locales)
      if (
        !doc.includes(
          `hreflang="${hreflang(alt)}" href="${new URL(relative(alt, page), site).href}"`,
        )
      )
        throw new Error(`Missing hreflang ${alt} on ${rel}`);
    if (
      !doc.includes(
        `hreflang="x-default" href="${new URL(relative('en', page), site).href}"`,
      )
    )
      throw new Error(`Missing x-default on ${rel}`);
    if (!serviceWorker.includes(`${rel}index.html`))
      throw new Error(`Offline route absent from service worker: ${rel}`);
    if (page !== 'privacy' && !doc.includes('"@type":"WebApplication"'))
      throw new Error(`Missing tool schema: ${rel}`);
  }
const sitemap = readFileSync(resolve(dist, 'sitemap.xml'), 'utf8');
const actual = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
if (
  (sitemap.match(/<xhtml:link /g) || []).length !==
  expected.size * (locales.length + 1)
)
  throw new Error('Incomplete sitemap hreflang');
if (
  actual.length !== expected.size ||
  new Set(actual).size !== expected.size ||
  actual.some((url) => !expected.has(url))
)
  throw new Error('Sitemap does not match deployed canonical pages');
if (
  !readFileSync(resolve(dist, '404.html'), 'utf8').includes(
    'name="robots" content="noindex, follow"',
  )
)
  throw new Error('404 should be noindex');
if (base === '/') {
  if (
    !readFileSync(resolve(dist, 'robots.txt'), 'utf8').includes(
      `Sitemap: ${new URL('sitemap.xml', site).href}`,
    )
  )
    throw new Error('Root robots.txt does not announce sitemap');
}
console.log(
  `Verified ${expected.size} canonical HTML pages, localized alternates, sitemap, 404 and PWA route cache`,
);

const llms = readFileSync(resolve(dist, 'llms.txt'), 'utf8');
if (
  !llms.startsWith('# VisionLab\n') ||
  !tools.every((page) => llms.includes(new URL(page + '/', site).href))
)
  throw new Error('Invalid llms.txt resource index');
if (
  existsSync(resolve(dist, '.well-known/ai-catalog.json')) ||
  existsSync(resolve(dist, '.well-known/ard.json'))
)
  throw new Error('Unexpected agent catalog: no external agent API is offered');
