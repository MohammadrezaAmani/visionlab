import './src/i18n/server.ts';
import type { Plugin } from 'vite';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  locales,
  route,
  tools,
  publicUrl,
  parseRoute,
  scopedPath,
  type Page,
} from './src/seo/content.ts';
import { readSponsors } from './src/seo/ads.ts';
import { renderDocument, sitemap, escapeHtml } from './src/seo/static.ts';
import {
  discoveryResponse,
  llmsText,
  robotsText,
} from './src/seo/discovery.ts';

export function visionSeoPlugin(): Plugin {
  let base = '/',
    site: string | undefined,
    verification: string | undefined;
  const middleware =
    (development: boolean) =>
    (req: IncomingMessage, res: ServerResponse, next: () => void) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      const path = (req.url || '').split('?')[0]!;
      const response = discoveryResponse(path, base, site, development);
      if (!response) return next();
      res.statusCode = response.status;
      res.setHeader('Content-Type', response.type);
      res.setHeader('Cache-Control', 'no-cache');
      res.end(req.method === 'HEAD' ? undefined : response.body);
    };
  return {
    name: 'vision-seo',
    configResolved(c) {
      base = c.base;
      site = c.env.VITE_SITE_URL;
      publicUrl(site, base);
      readSponsors(c.env.VITE_SPONSORS);
      verification = c.env.VITE_GOOGLE_SITE_VERIFICATION;
      if (verification && !/^[A-Za-z0-9_-]+$/.test(verification))
        throw new Error('Invalid Google Search Console verification token');
      if (!site && c.command === 'build')
        c.logger.warn(
          'VITE_SITE_URL unset: canonical URLs and sitemap omitted. Set it before deploying.',
        );
    },
    configureServer(server) {
      server.middlewares.use(middleware(true));
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware(false));
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.server) return;
        const path = (ctx.originalUrl ?? ctx.path).split('?')[0]!;
        const { locale, page } = parseRoute(
          path.startsWith(base) ? '/' + path.slice(base.length) : path,
        );
        return renderDocument(html, locale, page, base, site);
      },
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const entry = bundle['index.html'];
        if (!entry || entry.type !== 'asset')
          throw new Error('Missing built index.html');
        const html = String(entry.source).replace(
          '</head>',
          verification
            ? `<meta name="google-site-verification" content="${verification}">\n</head>`
            : '</head>',
        );
        // Discover the hashed route chunk from Rollup, not a hard-coded filename.
        // Start its request with the document rather than waiting for the shell JS.
        // Rollup may place a lazily imported module in a shared chunk without
        // a facade. Module ownership still identifies the correct preload.
        const findEntry = (source: string) =>
          Object.values(bundle).find(
            (entry) =>
              entry.type === 'chunk' &&
              [entry.facadeModuleId, ...(entry.moduleIds ?? [])].some((id) =>
                id?.replaceAll('\\', '/').endsWith(source),
              ),
          );
        const toolEntry = findEntry('/src/vision/ObjectTool.tsx');
        const photoEntry = findEntry('/src/vision/PhotoOrganizer.tsx');
        const localeEntries = new Map(
          locales.map((locale) => [
            locale,
            findEntry(`/src/i18n/data/${locale}.ts`),
          ]),
        );
        const render = (l: (typeof locales)[number], p: Page) => {
          const files = new Set<string>();
          const collect = (file: string) => {
            const chunk = bundle[file];
            if (!chunk || chunk.type !== 'chunk' || files.has(file)) return;
            files.add(file);
            for (const dependency of chunk.imports ?? []) collect(dependency);
          };
          if ((p === 'object-detection' || p === 'object-counter') && toolEntry)
            collect(toolEntry.fileName);
          if (p === 'photo-organizer' && photoEntry)
            collect(photoEntry.fileName);
          const localeEntry = localeEntries.get(l);
          if (localeEntry) collect(localeEntry.fileName);
          const preload = [...files]
            .map((file) => escapeHtml(scopedPath(base, '/' + file)))
            .filter((href) => !html.includes(`href="${href}"`))
            .map((href) => `<link rel="modulepreload" href="${href}">`)
            .join('\n');
          return renderDocument(
            preload ? html.replace('</head>', `${preload}\n</head>`) : html,
            l,
            p,
            base,
            site,
          );
        };
        entry.source = render('en', 'object-detection');
        for (const l of locales)
          for (const p of [...tools, 'privacy', 'settings'] as const)
            this.emitFile({
              type: 'asset',
              fileName: route(l, p).slice(1) + 'index.html',
              source: render(l, p),
            });
        this.emitFile({
          type: 'asset',
          fileName: '404.html',
          source: render('en', '404'),
        });
        if (site)
          this.emitFile({
            type: 'asset',
            fileName: 'sitemap.xml',
            source: sitemap(base, site),
          });
        if (base === '/')
          this.emitFile({
            type: 'asset',
            fileName: 'robots.txt',
            source: robotsText(base, site),
          });
        this.emitFile({
          type: 'asset',
          fileName: 'llms.txt',
          source: llmsText(base, site),
        });
        this.emitFile({ type: 'asset', fileName: '.nojekyll', source: '' });
      },
    },
  };
}
