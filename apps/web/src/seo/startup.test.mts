import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { discoveryResponse, llmsText, robotsText } from './discovery.ts';
import { visionSeoPlugin } from '../../seoBuild.ts';
import { renderDocument } from './static.ts';
import { locales } from '../i18n/registry.ts';
import { route, tools } from './content.ts';
const template = readFileSync(
  new URL('../../index.html', import.meta.url),
  'utf8',
);
const site = 'https://publisher.github.io/VisionLab/';
test('discovery endpoints serve real text or a genuine 404, never SPA HTML', () => {
  for (const base of ['/', '/VisionLab/']) {
    const url = base === '/' ? 'https://example.com/' : site;
    const r = discoveryResponse('/robots.txt', base, url, true)!;
    assert.equal(r.status, 200);
    assert.equal(r.type, 'text/plain; charset=utf-8');
    assert.equal(r.body, robotsText(base, url));
    assert.ok(r.body.includes(`Sitemap: ${url}sitemap.xml`));
    const l = discoveryResponse(base + 'llms.txt', base, url, true)!;
    assert.equal(l.status, 200);
    assert.ok(l.body.startsWith('# VisionLab\n'));
    assert.ok(l.body.includes(url + 'object-counter/'));
    for (const path of [
      '/.well-known/ai-catalog.json',
      '/.well-known/ard.json',
      base + '.well-known/ai-catalog.json',
    ])
      assert.equal(discoveryResponse(path, base, url, true)?.status, 404);
    assert.equal(
      discoveryResponse(base + 'object-detection/', base, url, true),
      undefined,
    );
  }
  assert.equal(
    discoveryResponse('/robots.txt', '/VisionLab/', site, false)?.status,
    404,
  );
  assert.equal(
    discoveryResponse('/llms.txt', '/VisionLab/', site, false)?.status,
    404,
  );
  assert.equal(
    discoveryResponse('/VisionLab/llms.txt', '/VisionLab/', site, false)
      ?.status,
    200,
  );
  assert.equal(robotsText('/', undefined), 'User-agent: *\nAllow: /\n');
  assert.ok(llmsText('/', undefined).includes('](/object-counter/)'));
});
test('dev HTML transform prerenders the actual requested tool and language; production hook leaves HTML alone', () => {
  const plugin = visionSeoPlugin() as any;
  plugin.configResolved({
    base: '/VisionLab/',
    env: {},
    command: 'serve',
    logger: { warn() {} },
  });
  const hook = plugin.transformIndexHtml.handler;
  const html = hook(template, {
    path: '/index.html',
    originalUrl: '/VisionLab/fa/object-counter/?x=1',
    server: {},
  });
  assert.ok(html.includes('<html lang="fa" dir="rtl">'));
  assert.ok(html.includes('<h1>شمارش آنلاین اشیا</h1>'));
  assert.ok(html.includes('vision-static'));
  assert.equal(hook(template, { path: '/index.html' }), undefined);
});
test('production build emits valid root robots even without a site URL and a resource index', () => {
  for (const base of ['/', '/VisionLab/']) {
    const plugin = visionSeoPlugin() as any;
    plugin.configResolved({
      base,
      env: {},
      command: 'build',
      logger: { warn() {} },
    });
    const bundle: any = {
      'index.html': { type: 'asset', source: template },
      'assets/tool.js': {
        type: 'chunk',
        isDynamicEntry: true,
        fileName: 'assets/tool.js',
        facadeModuleId: '/project/src/vision/ObjectTool.tsx',
      },
      'assets/photos.js': {
        type: 'chunk',
        isDynamicEntry: true,
        fileName: 'assets/photos.js',
        facadeModuleId: '/project/src/vision/PhotoOrganizer.tsx',
      },
      'assets/ja.js': {
        type: 'chunk',
        isDynamicEntry: true,
        fileName: 'assets/ja.js',
        facadeModuleId: '/project/src/i18n/data/ja.ts',
      },
      'assets/ckb.js': {
        type: 'chunk',
        isDynamicEntry: true,
        fileName: 'assets/ckb.js',
        facadeModuleId: '/project/src/i18n/data/ckb.ts',
      },
    };
    plugin.generateBundle.handler.call(
      {
        emitFile(a: any) {
          bundle[a.fileName] = a;
        },
      },
      {},
      bundle,
    );
    assert.equal(Boolean(bundle['robots.txt']), base === '/');
    assert.ok(bundle['llms.txt'].source.startsWith('# VisionLab'));
    assert.ok(
      bundle['object-detection/index.html'].source.includes(
        `rel="modulepreload" href="${base}assets/tool.js"`,
      ),
    );
    assert.ok(!bundle['settings/index.html'].source.includes('assets/tool.js'));
    assert.ok(
      bundle['photo-organizer/index.html'].source.includes(
        `rel="modulepreload" href="${base}assets/photos.js"`,
      ),
    );
    assert.ok(
      !bundle['photo-organizer/index.html'].source.includes('assets/tool.js'),
    );
    assert.ok(
      !bundle['object-detection/index.html'].source.includes(
        'assets/photos.js',
      ),
    );
    assert.ok(
      bundle['fa/photo-organizer/index.html'].source.includes(
        '<h1>دسته‌بندی عکس‌ها</h1>',
      ),
    );
    assert.ok(bundle['llms.txt'].source.includes('photo-organizer/'));
    assert.ok(!bundle['privacy/index.html'].source.includes('assets/tool.js'));
    assert.ok(!bundle['.well-known/ai-catalog.json']);
    assert.equal(
      Object.keys(bundle).filter((k) => k.endsWith('.html')).length,
      locales.length * (tools.length + 2) + 2,
    );
    for (const l of locales)
      for (const p of [...tools, 'privacy', 'settings'] as const)
        assert.ok(bundle[route(l, p).slice(1) + 'index.html']);
    assert.ok(
      bundle['ja/object-detection/index.html'].source.includes(
        `rel="modulepreload" href="${base}assets/ja.js"`,
      ),
    );
    assert.ok(
      bundle['ckb/settings/index.html'].source.includes(
        `rel="modulepreload" href="${base}assets/ckb.js"`,
      ),
    );
    assert.ok(
      !bundle['ja/object-detection/index.html'].source.includes(
        'assets/ckb.js',
      ),
    );
    assert.ok(
      !bundle['object-detection/index.html'].source.includes('assets/ja.js'),
    );
  }
});
test('initial HTML has a self-contained scoped fallback with no remote font stylesheet', () => {
  const html = renderDocument(
    template,
    'en',
    'object-detection',
    '/',
    undefined,
  );
  assert.ok(html.includes('class="vision-page vision-static"'));
  assert.ok(html.includes('id="vision-static-style"'));
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.ok(!/\@import\s+url\([^)]*https?:/i.test(css));
});

test('route preloads include shared chunks whose facade module is absent', () => {
  const plugin = visionSeoPlugin() as any;
  plugin.configResolved({
    base: '/',
    env: {},
    command: 'build',
    logger: { warn() {} },
  });
  const bundle: any = {
    'index.html': { type: 'asset', source: template },
    'assets/object.js': {
      type: 'chunk',
      isDynamicEntry: true,
      fileName: 'assets/object.js',
      facadeModuleId: null,
      moduleIds: ['/project/src/vision/ObjectTool.tsx'],
    },
    'assets/photos.js': {
      type: 'chunk',
      isDynamicEntry: true,
      fileName: 'assets/photos.js',
      facadeModuleId: null,
      moduleIds: ['/project/src/vision/PhotoOrganizer.tsx'],
    },
  };
  plugin.generateBundle.handler.call(
    {
      emitFile(asset: any) {
        bundle[asset.fileName] = asset;
      },
    },
    {},
    bundle,
  );
  assert.ok(
    bundle['object-detection/index.html'].source.includes(
      'rel="modulepreload" href="/assets/object.js"',
    ),
  );
  assert.ok(
    bundle['photo-organizer/index.html'].source.includes(
      'rel="modulepreload" href="/assets/photos.js"',
    ),
  );
  assert.ok(!bundle['settings/index.html'].source.includes('assets/object.js'));
});
