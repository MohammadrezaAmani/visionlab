import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtemp,
  mkdir,
  readFile,
  writeFile,
  rm,
  readdir,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import {
  desktopModels,
  selectedPaths,
  stageDesktopAssets,
} from './desktop-assets.mjs';
import { detectorSpec, modelAssets } from '../src/vision/model-registry.mjs';

test('desktop profile includes required automatic and reference models, not every heavy model', () => {
  assert.deepEqual(
    desktopModels().map((m) => m.id),
    ['lite0', 'lite2', 'yolox-s', 'yolox-nano'],
  );
  assert.equal(desktopModels('standard').length, 8);
  assert.equal(desktopModels('all').length, 10);
  assert.throws(() => desktopModels('../unknown'));
});
test('desktop staging validates bytes, publishes only requested assets and never alters web inventory', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'visionlab-desktop-test-'));
  const source = join(temp, 'public'),
    dest = join(temp, 'stage'),
    assets = join(source, 'vision-assets');
  try {
    const selected = [detectorSpec('lite0')],
      weights = new Map(selected.flatMap(modelAssets)),
      manifest = {};
    await mkdir(assets, { recursive: true });
    await writeFile(join(source, 'icon.svg'), '<svg/>');
    // These are test-only bytes for packaging invariants; not inference fixtures.
    for (const path of selectedPaths(selected)) {
      const bytes = Buffer.alloc(2048, path.length);
      const file = join(assets, path);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, bytes);
      manifest[path] = {
        url: weights.get(path) ?? 'https://fixture.invalid/' + path,
        sha256: createHash('sha256').update(bytes).digest('hex'),
        bytes: bytes.length,
      };
    }
    await writeFile(join(assets, 'unused.onnx'), Buffer.alloc(4096));
    await writeFile(join(assets, 'manifest.json'), JSON.stringify(manifest));
    const inventory = await stageDesktopAssets(source, dest, selected);
    assert.deepEqual(
      Object.keys(inventory).sort(),
      selectedPaths(selected).sort(),
    );
    assert.equal(await readFile(join(dest, 'icon.svg'), 'utf8'), '<svg/>');
    assert.ok(
      !(await readdir(join(dest, 'vision-assets'))).includes('unused.onnx'),
    );
    assert.equal((await readFile(join(assets, 'unused.onnx'))).length, 4096);
    const bad = selectedPaths(selected)[0];
    await rm(join(assets, bad));
    await writeFile(join(assets, bad), Buffer.alloc(2048, 255));
    await assert.rejects(
      stageDesktopAssets(source, dest, selected),
      /integrity check/,
    );
    assert.deepEqual(
      JSON.parse(
        await readFile(join(dest, 'vision-assets', 'manifest.json'), 'utf8'),
      ),
      inventory,
    );
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
