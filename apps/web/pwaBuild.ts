import { createHash } from 'node:crypto';
import type { Plugin } from 'vite';
import { modelCacheRuntime } from './modelCacheBuild.ts';
import { imageCacheRuntime } from './imageCacheRuntime.ts';

/** Vite emits a scope-correct manifest and a cache-bounded service worker for GitHub Pages. */
export function pwaManifest(base: string) {
  return {
    id: base,
    name: 'VisionLab — Vision & Photo Tools',
    short_name: 'VisionLab',
    description:
      'Private on-device object detection, counting and photo organization',
    lang: 'en',
    dir: 'ltr',
    start_url: base,
    scope: base,
    display: 'standalone',
    display_override: ['standalone'],
    background_color: '#141414',
    theme_color: '#1d1d1d',
    icons: [
      {
        src: `${base}icons/icon-192.png`,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `${base}icons/icon-512.png`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `${base}icons/maskable-512.png`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Object Detection',
        short_name: 'Detection',
        url: `${base}object-detection/`,
        icons: [{ src: `${base}icons/icon-192.png`, sizes: '192x192' }],
      },
      {
        name: 'Object Counter',
        short_name: 'Counter',
        url: `${base}object-counter/`,
        icons: [{ src: `${base}icons/icon-192.png`, sizes: '192x192' }],
      },
      {
        name: 'Photo Organizer',
        short_name: 'Photos',
        url: `${base}photo-organizer/`,
        icons: [{ src: `${base}icons/icon-192.png`, sizes: '192x192' }],
      },
    ],
  };
}

/** Cache the static shell and public image subresources, never playback requests. */
export function pwaServiceWorker(
  base: string,
  files: string[],
  revision: string,
  externalRoot?: string,
) {
  const paths = [
    ...new Set([
      'index.html',
      'manifest.webmanifest',
      'favicon.ico',
      'icons/icon-32.png',
      'icons/icon-48.png',
      'icon.svg',
      'vision-worker.js',
      'yolox-runtime.mjs',
      'apple-touch-icon.png',
      'icons/icon-192.png',
      'icons/icon-512.png',
      'icons/maskable-512.png',
      ...files,
    ]),
  ];
  const safePrefix = base.replace(/[^a-z0-9-]/gi, '_');
  const cachePrefix = `youtv-pwa-${safePrefix}-`;
  const cacheName = `${cachePrefix}${revision}`;
  return `/* YouTV static app-shell and public image cache. IPTV playback is network-only. */
'use strict';
const CACHE_NAME=${JSON.stringify(cacheName)};
const CACHE_PREFIX=${JSON.stringify(cachePrefix)};
const PATHS=${JSON.stringify(paths)};
const ASSETS=PATHS.map(path=>new URL(path,self.registration.scope).href);
const STATIC=new Set(ASSETS);
${modelCacheRuntime(externalRoot)}
${imageCacheRuntime(cachePrefix)}
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(ASSETS)));
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys()){
      if(key.startsWith(CACHE_PREFIX)&&key!==CACHE_NAME&&key!==IMAGE_CACHE&&key!==IMAGE_META)await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('message',event=>{
  if(event.data&&event.data.type==='SKIP_WAITING')self.skipWaiting();
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  if(visionFetch(event))return;
  const url=new URL(request.url);
  // Cross-origin image subresources of a controlled page reach this worker.
  if(!STATIC.has(url.href)&&publicImageRequest(request,url)){
    event.respondWith(cachedPublicImage(request));
    return;
  }
  if(url.origin!==self.location.origin)return;
  if(!url.pathname.startsWith(new URL(self.registration.scope).pathname))return;
  if(request.mode==='navigate'){
    event.respondWith((async()=>{
      try {return await fetch(request);}
      catch {const exact=await caches.match(url.origin+url.pathname);if(exact)return exact;const directory=url.pathname.replace(/\\/+$/,'')+'/index.html';return (await caches.match(url.origin+directory))||Response.error();}
    })());
    return;
  }
  // Only the build-time allowlist is cached; never cache playlists, URLs with tokens,
  // /sources/, video, range requests or API responses through the app-shell cache.
  if(request.headers.has('range')||url.search||!STATIC.has(url.href))return;
  event.respondWith((async()=>{
    const cached=await caches.match(url.href);
    return cached||fetch(request);
  })());
});
`;
}

/** Development uses persistent asset caching without caching HMR, app code,
 * navigation documents or media. It shares the compatible image cache schema. */
export function devAssetServiceWorker(base: string) {
  const prefix = `youtv-pwa-${base.replace(/[^a-z0-9-]/gi, '_')}-`;
  return `"use strict";\n${imageCacheRuntime(prefix)}
${modelCacheRuntime()}
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  if(visionFetch(event))return;
  if(event.request.method==='GET'&&publicImageRequest(event.request,new URL(event.request.url)))
    event.respondWith(cachedPublicImage(event.request));
});`;
}

export function youtvPwaPlugin(externalRoot?: string): Plugin {
  let base = '/';
  return {
    name: 'youtv-pwa-shell',
    configResolved(config) {
      base = config.base;
      if (!base.startsWith('/'))
        throw new Error(
          'YouTV PWA requires an absolute VITE_BASE_PATH, such as / or /repo/',
        );
      if (!base.endsWith('/')) base += '/';
    },
    configureServer(server) {
      // The dev worker caches only public images/fonts. HMR and source modules
      // remain network-only; production still uses the versioned shell worker.
      server.middlewares.use((req, res, next) => {
        const path = (req.url || '').split('?')[0];
        if (path === `${base}image-cache-sw.js`) {
          res.statusCode = 200;
          res.setHeader(
            'Content-Type',
            'application/javascript; charset=utf-8',
          );
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('Service-Worker-Allowed', base);
          res.end(devAssetServiceWorker(base));
          return;
        }
        if (path !== `${base}manifest.webmanifest`) return next();
        res.statusCode = 200;
        res.setHeader(
          'Content-Type',
          'application/manifest+json; charset=utf-8',
        );
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(pwaManifest(base)));
      });
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const fileNames = Object.keys(bundle)
          .filter(
            (name) =>
              (name.startsWith('assets/') ||
                /(?:^|\/)index\.html$/.test(name)) &&
              /\.(?:js|css|woff2?|ttf|otf|png|jpe?g|svg|webp|avif|gif|ico|html)$/i.test(
                name,
              ),
          )
          .sort();
        const digest = createHash('sha256');
        for (const name of fileNames) {
          const entry = bundle[name];
          if (!entry) continue;
          digest.update(name);
          if (entry.type === 'asset') digest.update(entry.source);
          else digest.update(entry.code);
        }
        const index = bundle['index.html'];
        if (index?.type === 'asset') digest.update(index.source);
        digest.update(modelCacheRuntime(externalRoot));
        const revision = digest.digest('hex').slice(0, 16);
        this.emitFile({
          type: 'asset',
          fileName: 'manifest.webmanifest',
          source: JSON.stringify(pwaManifest(base), null, 2),
        });
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: pwaServiceWorker(base, fileNames, revision, externalRoot),
        });
      },
    },
  };
}
