import test from 'node:test';
import assert from 'node:assert/strict';
import { allPacks } from './server.ts';
import { rows } from './base-translations.ts';
import { locales, rtl, hreflang, languageNames } from './registry.ts';
import { baseLocales, isBaseLocale } from './pack.ts';
import {
  matchLanguage,
  negotiateLanguage,
  timeZoneLanguage,
  searchLanguages,
} from './preference.ts';
import { landingLanguagePath } from './startup.ts';
import {
  toolContent,
  pageLabels,
  tools,
  route,
  parseRoute,
} from '../seo/content.ts';
import { navigationItems } from '../app/navigation.ts';
import { toolGuide, faqHeading } from '../seo/guide.ts';
test('all 30 languages have complete real translation bundles and independent tool copy', () => {
  assert.equal(locales.length, 30);
  assert.equal(Object.keys(allPacks).length, 25);
  for (const l of locales) {
    assert.ok(languageNames[l]);
    assert.ok(pageLabels(l).privacy);
    assert.ok(faqHeading(l));
    for (const p of tools) {
      assert.ok(toolContent(l)[p].body.length > 30);
      assert.ok(toolContent(l)[p].steps.length >= 2);
      assert.ok(toolGuide(l)[p].questions.length >= 2);
      if (l !== 'en')
        assert.notEqual(toolGuide(l)[p].heading, toolGuide('en')[p].heading);
    }
  }
  for (const [l, pack] of Object.entries(allPacks)) {
    assert.deepEqual(
      Object.keys(pack.translation).sort(),
      Object.keys(rows).sort(),
      l,
    );
    assert.ok(
      Object.values(pack.translation).every((s) => s.trim().length > 0),
      l,
    );
  }
  for (const values of Object.values(rows))
    assert.equal(values.length, baseLocales.length);
});
test('BCP47 negotiation respects scripts and regional variants', () => {
  for (const [tag, expected] of Object.entries({
    'zh-TW': 'zh-Hant',
    'zh-HK': 'zh-Hant',
    'zh-MO': 'zh-Hant',
    'zh-CN': 'zh-Hans',
    'zh-Hant-CN': 'zh-Hant',
    'zh-Hans-TW': 'zh-Hans',
    zh: 'zh-Hans',
    'en-US': 'en',
    'es-MX': 'es',
    'kmr-TR': 'ku',
    'ckb-IQ': 'ckb',
    'ku-Arab': 'ckb',
    'ku-Latn': 'ku',
    'iw-IL': 'he',
    'no-NO': 'nb',
    'pt-BR': 'pt',
  }))
    assert.equal(matchLanguage(tag), expected, tag);
  assert.equal(matchLanguage('not a locale'), undefined);
  assert.equal(matchLanguage('xx-YY'), undefined);
});
test('manual preference wins; browser preference precedes ambiguous geography', () => {
  assert.equal(negotiateLanguage(['ja-JP'], 'Europe/Berlin', 'ckb'), 'ckb');
  assert.equal(negotiateLanguage(['en-US'], 'Asia/Tokyo'), 'en');
  assert.equal(negotiateLanguage(['xx', 'fr-CA'], 'Asia/Tokyo'), 'fr');
  assert.equal(negotiateLanguage(['xx'], 'Asia/Tokyo'), 'ja');
  assert.equal(negotiateLanguage([], 'Asia/Taipei'), 'zh-Hant');
  assert.equal(negotiateLanguage([], 'Asia/Tehran'), 'fa');
  assert.equal(negotiateLanguage([], 'UTC'), 'en');
  assert.equal(timeZoneLanguage('UTC'), undefined);
});
test('only unlocalized landing paths may select language automatically', () => {
  assert.equal(landingLanguagePath('/', '/', 'ja'), '/ja/object-detection/');
  assert.equal(
    landingLanguagePath('/VisionLab/', '/VisionLab/', 'ckb'),
    '/VisionLab/ckb/object-detection/',
  );
  assert.equal(
    landingLanguagePath('/VisionLab/index.html', '/VisionLab/', 'de'),
    '/VisionLab/de/object-detection/',
  );
  for (const p of [
    '/fa/object-detection/',
    '/object-counter/',
    '/photo-organizer/',
    '/ckb/photo-organizer/',
    '/settings/',
    '/privacy/',
    '/ja/object-detection/',
  ])
    assert.equal(landingLanguagePath(p, '/', 'de'), undefined);
  assert.equal(landingLanguagePath('/', '/', 'en'), undefined);
});
test('native names, language codes, Kurdish aliases and recommended order are searchable', () => {
  assert.deepEqual(searchLanguages('', 'fa', ['ja', 'fa', 'ckb']).slice(0, 3), [
    'fa',
    'ja',
    'ckb',
  ]);
  assert.deepEqual(searchLanguages('日本語', 'en', []), ['ja']);
  assert.deepEqual(searchLanguages('Japanese', 'en', []), ['ja']);
  assert.deepEqual(searchLanguages('کوردی', 'fa', []).sort(), ['ckb', 'ku']);
  assert.deepEqual(searchLanguages('Kurdish', 'en', []).sort(), ['ckb', 'ku']);
  assert.ok(searchLanguages('中文', 'en', []).includes('zh-Hant'));
  assert.equal(searchLanguages('zzzzzzz', 'en', []).length, 0);
});
test('Kurdish variants and Chinese scripts retain distinct SEO and text directions', () => {
  assert.equal(hreflang('ckb'), 'ku-Arab');
  assert.equal(hreflang('ku'), 'ku-Latn');
  assert.equal(hreflang('zh-Hans'), 'zh-Hans');
  assert.equal(hreflang('zh-Hant'), 'zh-Hant');
  assert.deepEqual(locales.filter(rtl), ['fa', 'ar', 'he', 'ckb']);
  assert.equal(new Set(locales.map(hreflang)).size, locales.length);
});

test('photo organizer shares sidebar, mobile and localized navigation registry', () => {
  assert.deepEqual(
    navigationItems.map((n) => n.page),
    [...tools, 'settings'],
  );
  for (const l of locales) {
    for (const n of navigationItems) {
      assert.deepEqual(parseRoute(route(l, n.page)), {
        locale: l,
        page: n.page,
      });
      const translation = isBaseLocale(l)
        ? Object.fromEntries(
            Object.entries(rows).map(([k, v]) => [
              k,
              v[baseLocales.indexOf(l)]!,
            ]),
          )
        : allPacks[l].translation;
      assert.ok(translation[n.key]);
      assert.ok(translation[n.mobileKey]);
    }
  }
});
