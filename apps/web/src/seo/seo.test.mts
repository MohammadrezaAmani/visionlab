import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../i18n/server.ts';
import { rtl } from '../i18n/registry.ts';
import {
  toolContent,
  locales,
  parseRoute,
  publicUrl,
  route,
  scopedPath,
  tools,
} from './content.ts';
import { escapeHtml, metadata, renderDocument, sitemap } from './static.ts';
import { readSponsors } from './ads.ts';
import { toolGuide, faqHeading } from './guide.ts';
const template = readFileSync(
  new URL('../../index.html', import.meta.url),
  'utf8',
);
const base = '/VisionLab/',
  site = 'https://publisher.github.io/VisionLab/';
test('all locale and page routes round trip with case-sensitive project base', () => {
  for (const l of locales)
    for (const p of [...tools, 'settings', 'privacy'] as const) {
      assert.deepEqual(parseRoute(route(l, p)), { locale: l, page: p });
      assert.equal(scopedPath(base, route(l, p)), base + route(l, p).slice(1));
    }
  assert.equal(parseRoute('/').page, 'object-detection');
  assert.deepEqual(parseRoute('/fa/object-counter/index.html'), {
    locale: 'fa',
    page: 'object-counter',
  });
  assert.equal(parseRoute('/unknown/').page, '404');
  assert.equal(parseRoute('/en/object-counter/').page, '404');
});
test('validate the configured deployment origin and exact path', () => {
  assert.equal(publicUrl(site, base)?.href, site);
  assert.equal(publicUrl(undefined, base), undefined);
  for (const bad of [
    'http://publisher.github.io/VisionLab/',
    'https://publisher.github.io/',
    'https://publisher.github.io/visionlab/',
    'https://publisher.github.io/VisionLab/?x=1',
  ])
    assert.throws(() => publicUrl(bad, base));
});
test('pre-render every tool and locale with independent canonical, visible content, links and reciprocal hreflang', () => {
  for (const l of locales)
    for (const p of tools) {
      const html = renderDocument(template, l, p, base, site),
        m = metadata(l, p, base, site);
      assert.ok(
        html.includes(`<html lang="${l}" dir="${rtl(l) ? 'rtl' : 'ltr'}">`),
      );
      assert.equal(html.match(/<title>/g)?.length, 1);
      assert.equal(html.match(/name="description"/g)?.length, 1);
      assert.ok(
        html.includes(
          `<link rel="canonical" href="${site + route(l, p).slice(1)}">`,
        ),
      );
      assert.equal(
        html.match(/<link rel="alternate" hreflang=/g)?.length,
        locales.length + 1,
      );
      for (const alt of m.alternates)
        assert.ok(html.includes(`hreflang="${alt.lang}" href="${alt.url}"`));
      assert.ok(
        html.includes(`<h1>${escapeHtml(toolGuide(l)[p].heading)}</h1>`),
      );
      assert.ok(html.includes(escapeHtml(toolContent(l)[p].body)));
      assert.ok(
        html.includes(
          `href="${base + route(l, p === 'object-counter' ? 'object-detection' : 'object-counter').slice(1)}"`,
        ),
      );
      assert.ok(html.includes('"@type":"WebApplication"'));
      assert.ok(html.includes('name="twitter:card"'));
      assert.ok(html.includes('property="og:image"'));
    }
});
test('sitemap only contains real indexable canonical pages, including root deployments', () => {
  for (const [b, s] of [
    [base, site],
    ['/', 'https://example.com/'],
  ]) {
    const xml = sitemap(b!, s!);
    assert.equal(
      xml.match(/<loc>/g)?.length,
      locales.length * (tools.length + 1),
    );
    for (const l of locales)
      for (const p of [...tools, 'privacy'] as const)
        assert.ok(xml.includes(`<loc>${s + route(l, p).slice(1)}</loc>`));
    assert.ok(!xml.includes('settings/'));
    assert.ok(!xml.includes('404'));
  }
});
test('settings and 404 are noindex, never canonical or schema; local build invents no domain', () => {
  for (const p of ['settings', '404'] as const) {
    const h = renderDocument(template, 'en', p, base, site);
    assert.ok(h.includes('content="noindex, follow"'));
    assert.ok(!h.includes('rel="canonical"'));
    assert.ok(!h.includes('application/ld+json'));
  }
  const h = renderDocument(template, 'en', 'object-counter', base, undefined);
  assert.ok(!h.includes('rel="canonical"'));
  assert.ok(!h.includes('hreflang="x-default"'));
});
test('sponsor config accepts only real named HTTPS placements', () => {
  assert.deepEqual(readSponsors(undefined), {});
  assert.deepEqual(readSponsors(''), {});
  assert.equal(
    readSponsors(
      '{"top":{"title":"Sponsor","description":"Visit sponsor","url":"https://example.com"}}',
    ).top?.url,
    'https://example.com/',
  );
  for (const raw of [
    '[]',
    'null',
    '{"unknown":{}}',
    '{"top":{"title":"x","description":"y","url":"javascript:alert(1)"}}',
    '{"top":{"title":"","description":"y","url":"https://example.com"}}',
  ])
    assert.throws(() => readSponsors(raw));
});

test('tool guides and social cards are localized and rendered in initial HTML', () => {
  for (const l of locales)
    for (const p of tools) {
      const html = renderDocument(template, l, p, base, site);
      assert.ok(html.includes(escapeHtml(faqHeading(l))));
      for (const [q, a] of toolGuide(l)[p].questions) {
        assert.ok(html.includes(escapeHtml(q)));
        assert.ok(html.includes(escapeHtml(a)));
      }
      if (p === 'photo-organizer') {
        assert.ok(html.includes('name="twitter:card" content="summary"'));
        assert.ok(
          html.includes(
            `property="og:image" content="${site}icons/icon-512.png"`,
          ),
        );
      } else {
        assert.ok(
          html.includes('name="twitter:card" content="summary_large_image"'),
        );
        assert.ok(
          html.includes(`property="og:image" content="${site}social/${p}.png"`),
        );
        const png = readFileSync(
          new URL(`../../public/social/${p}.png`, import.meta.url),
        );
        assert.equal(png.readUInt32BE(16), 1200);
        assert.equal(png.readUInt32BE(20), 630);
      }
    }
});
test('sitemap alternates include the same complete reciprocal language set as HTML', () => {
  const xml = sitemap(base, site);
  for (const l of locales)
    for (const p of [...tools, 'privacy'] as const) {
      const section = xml
        .split(`<loc>${site + route(l, p).slice(1)}</loc>`)[1]!
        .split('</url>')[0]!;
      for (const a of metadata(l, p, base, site).alternates)
        assert.ok(section.includes(`hreflang="${a.lang}" href="${a.url}"`));
    }
  assert.equal(
    (xml.match(/<xhtml:link /g) || []).length,
    locales.length * (tools.length + 1) * (locales.length + 1),
  );
});
