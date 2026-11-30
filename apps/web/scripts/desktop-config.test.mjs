import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const json = async (path) => JSON.parse(await read(path));
test('desktop config isolates output, main window permission and local exports', async () => {
  const c = await json('../src-tauri/tauri.conf.json'),
    cap = await json('../src-tauri/capabilities/main.json'),
    pkg = await json('../package.json');
  assert.equal(c.build.frontendDist, '../dist-desktop');
  assert.equal(c.build.devUrl, 'http://127.0.0.1:1420');
  assert.equal(c.app.windows[0].create, false);
  assert.equal(c.app.windows[0].dragDropEnabled, false);
  assert.deepEqual(cap.windows, ['main']);
  assert.deepEqual(cap.permissions, ['allow-save-export']);
  assert.match(
    c.app.security.headers['Permissions-Policy'],
    /camera=\(self\).*microphone=\(\)/,
  );
  assert.equal(
    c.app.security.headers['Cross-Origin-Embedder-Policy'],
    'require-corp',
  );
  assert.match(c.app.security.csp, /frame-src 'none'/);
  assert.match(c.app.security.csp, /wasm-unsafe-eval/);
  assert.match(
    pkg.scripts['desktop:frontend:build'],
    /vite build --mode desktop/,
  );
  assert.doesNotMatch(pkg.scripts.build, /desktop/);
  assert.match(
    await read('../src-tauri/Info.plist'),
    /NSCameraUsageDescription/,
  );
  assert.match(
    await read('../src-tauri/Entitlements.plist'),
    /com.apple.security.device.camera/,
  );
  for (const name of c.bundle.icon)
    assert.ok(
      (await readFile(new URL('../src-tauri/' + name, import.meta.url)))
        .length > 100,
    );
});
test('local model URLs work in the native protocol with hash routing', () => {
  assert.equal(
    new URL('/vision-assets/', 'tauri://localhost/#/fa/object-counter/').href,
    'tauri://localhost/vision-assets/',
  );
  assert.equal(
    new URL('/vision-assets/', 'https://tauri.localhost/#/fa/object-counter/')
      .href,
    'https://tauri.localhost/vision-assets/',
  );
});
