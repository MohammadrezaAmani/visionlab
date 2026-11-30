import test from 'node:test';
import assert from 'node:assert/strict';
import { visionSeoPlugin } from '../../seoBuild.ts';
import { robotsText } from './discovery.ts';

test('actual middleware responds to discovery GET/HEAD without falling into HTML', async () => {
  const { createServer } = await import('node:http');
  const plugin = visionSeoPlugin() as any;
  plugin.configResolved({
    base: '/',
    env: {},
    command: 'serve',
    logger: { warn() {} },
  });
  let handle: any;
  plugin.configureServer({
    middlewares: {
      use(fn: any) {
        handle = fn;
      },
    },
  });
  const server = createServer((req, res) =>
    handle(req, res, () => {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/html');
      res.end('<html></html>');
    }),
  );
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    const r = await fetch(origin + '/robots.txt');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type')!, /^text\/plain/);
    assert.equal(await r.text(), robotsText('/'));
    const l = await fetch(origin + '/llms.txt?cache=1');
    assert.equal(l.status, 200);
    assert.match(await l.text(), /^# VisionLab/);
    const h = await fetch(origin + '/robots.txt', { method: 'HEAD' });
    assert.equal(h.status, 200);
    assert.equal(await h.text(), '');
    const a = await fetch(origin + '/.well-known/ai-catalog.json');
    assert.equal(a.status, 404);
    assert.equal(await a.text(), 'Not found\n');
    const p = await fetch(origin + '/object-detection/');
    assert.equal(await p.text(), '<html></html>');
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((e) => (e ? reject(e) : resolve())),
    );
  }
});
