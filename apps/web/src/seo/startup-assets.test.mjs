import test from 'node:test';
import assert from 'node:assert/strict';
import { startupGraph } from '../../../../scripts/verify-startup-assets.mjs';

test('startup asset report follows only real static imports and the initially rendered tool', () => {
  // A small synthetic Rollup manifest exercises graph traversal, not size or speed claims.
  const manifest = {
    'index.html': {
      isEntry: true,
      file: 'assets/main.js',
      imports: ['shared'],
      dynamicImports: ['src/vision/ObjectTool.tsx', 'settings'],
    },
    shared: { file: 'assets/shared.js', css: ['assets/shared.css'] },
    'src/vision/ObjectTool.tsx': {
      src: 'src/vision/ObjectTool.tsx',
      file: 'assets/tool.js',
      imports: ['shared'],
      dynamicImports: ['results'],
    },
    results: { src: 'src/vision/ResultsTable.tsx', file: 'assets/results.js' },
    settings: { src: 'src/app/SettingsPage.tsx', file: 'assets/settings.js' },
  };
  assert.deepEqual(startupGraph(manifest), {
    files: [
      'assets/main.js',
      'assets/shared.css',
      'assets/shared.js',
      'assets/tool.js',
    ],
    toolFile: 'assets/tool.js',
  });
  assert.throws(
    () =>
      startupGraph({
        ...manifest,
        shared: {
          file: 'assets/shared.js',
          assets: ['vision-assets/model.onnx'],
        },
      }),
    /Heavy or archived/,
  );
  assert.throws(
    () =>
      startupGraph({
        ...manifest,
        shared: { file: 'assets/shared.js', imports: ['results'] },
      }),
    /Deferred component/,
  );
});

test('photo organizer has an independent startup graph', () => {
  const manifest = {
    'index.html': {
      isEntry: true,
      file: 'assets/main.js',
      dynamicImports: [
        'src/vision/ObjectTool.tsx',
        'src/vision/PhotoOrganizer.tsx',
      ],
    },
    'src/vision/ObjectTool.tsx': { file: 'assets/object.js' },
    'src/vision/PhotoOrganizer.tsx': {
      file: 'assets/photo.js',
      dynamicImports: ['photo-model'],
    },
    'photo-model': {
      file: 'assets/model.js',
      assets: ['vision-assets/weight.onnx'],
    },
  };
  assert.deepEqual(startupGraph(manifest, 'PhotoOrganizer'), {
    files: ['assets/main.js', 'assets/photo.js'],
    toolFile: 'assets/photo.js',
  });
  assert.deepEqual(startupGraph(manifest), {
    files: ['assets/main.js', 'assets/object.js'],
    toolFile: 'assets/object.js',
  });
});

test('shared dynamic route chunks remain discoverable when Vite omits their source path', () => {
  const manifest = {
    'index.html': { isEntry: true, file: 'assets/main.js' },
    '_ObjectTool-hash.js': {
      name: 'ObjectTool',
      isDynamicEntry: true,
      file: 'assets/object.js',
      imports: ['index.html'],
    },
    '_PhotoOrganizer-hash.js': {
      name: 'PhotoOrganizer',
      isDynamicEntry: true,
      file: 'assets/photo.js',
      imports: ['index.html'],
    },
  };
  assert.equal(startupGraph(manifest).toolFile, 'assets/object.js');
  assert.equal(
    startupGraph(manifest, 'PhotoOrganizer').toolFile,
    'assets/photo.js',
  );
});
