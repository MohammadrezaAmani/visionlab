import test from 'node:test';
import assert from 'node:assert/strict';
import {
  excludedVisionModule,
  visionFeatureAliases,
  visionLeanBuildPlugin,
} from '../../leanBuild.ts';

test('lean profile rejects workbook, XML and image editor modules, not CSV or table UI', () => {
  for (const id of [
    '/repo/node_modules/exceljs/dist/exceljs.min.js',
    'C:\\repo\\node_modules\\react-easy-crop\\index.js',
    '/repo/apps/web/src/template/data/xml-import.ts',
    '/repo/apps/web/src/template/data/ImportSourceDialog.tsx',
    '/repo/apps/web/src/template/forms/ImageEditor.tsx?foo',
  ])
    assert.equal(excludedVisionModule(id), true, id);
  for (const id of [
    '/repo/apps/web/src/template/data/DataTable.tsx',
    '/repo/apps/web/src/template/data/ExportDialog.tsx',
    '/repo/apps/web/src/template/data/stream-export.ts',
    '/repo/apps/web/src/vision/ObjectTool.tsx',
  ])
    assert.equal(excludedVisionModule(id), false, id);
});
test('build guard checks lazy chunks and allows the explicit full-template profile', () => {
  // Synthetic Rollup output tests the guard, not an actual application build.
  const plugin = visionLeanBuildPlugin() as any;
  const context = {
    error(message: string) {
      throw new Error(message);
    },
  };
  const good = {
    type: 'chunk',
    fileName: 'assets/results-a.js',
    modules: {
      '/repo/src/template/data/DataTable.tsx': { renderedLength: 500 },
    },
  };
  const bad = {
    type: 'chunk',
    fileName: 'assets/hidden-a.js',
    modules: {
      '/repo/node_modules/exceljs/dist/exceljs.min.js': { renderedLength: 100 },
    },
  };
  plugin.configResolved({ env: {} });
  assert.doesNotThrow(() => plugin.generateBundle.call(context, {}, { good }));
  assert.throws(
    () => plugin.generateBundle.call(context, {}, { good, bad }),
    /exceljs/,
  );
  assert.throws(
    () =>
      plugin.generateBundle.call(
        context,
        {},
        { bad: { ...good, fileName: 'assets/xml-import-hash.js' } },
      ),
    /xml-import/,
  );
  plugin.configResolved({ env: { VITE_TEMPLATE_FULL_FEATURES: '1' } });
  assert.doesNotThrow(() => plugin.generateBundle.call(context, {}, { bad }));
});

test('lean export profile resolves before the generic template alias, with no Excel runtime import', async () => {
  const aliases = visionFeatureAliases(false);
  assert.equal(aliases.length, 1);
  const alias = aliases[0]!;
  assert.ok(alias.find.test('@/template/data/xlsx-export-profile'));
  assert.ok(!alias.find.test('@/template/data/DataTable'));
  assert.ok(!alias.find.test('@/template/data/xlsx-export-profile-other'));
  assert.ok(
    alias.replacement.endsWith('/src/template/data/xlsx-export-disabled.ts') ||
      alias.replacement.endsWith(
        '\\src\\template\\data\\xlsx-export-disabled.ts',
      ),
  );
  const { pathToFileURL } = await import('node:url');
  const profile = await import(pathToFileURL(alias.replacement).href);
  assert.equal(profile.xlsxExporter, null);
  assert.deepEqual(visionFeatureAliases(true), []);
  assert.equal(
    excludedVisionModule(
      '/repo/apps/web/src/template/data/xlsx-export-profile.ts',
    ),
    true,
  );
  assert.equal(
    excludedVisionModule(
      '/repo/apps/web/src/template/data/xlsx-export-disabled.ts',
    ),
    false,
  );
});
