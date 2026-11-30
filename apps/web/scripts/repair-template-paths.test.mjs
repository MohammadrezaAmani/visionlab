import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  existsSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { repairTemplatePaths } from './repair-template-paths.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'youtv-registry-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const app = join(root, 'apps/web');
  const misplaced = join(app, '@/template/shadcn');
  const workspaceMisplaced = join(root, '@/template/shadcn');
  const target = join(app, 'src/template/shadcn');
  const put = (path, content) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  };
  return { root, app, misplaced, workspaceMisplaced, target, put };
}
test('recovers both literal alias locations, preserves unrelated files, and is idempotent', (t) => {
  const f = fixture(t);
  f.put(join(f.misplaced, 'button.tsx'), 'button');
  f.put(join(f.workspaceMisplaced, 'input.tsx'), 'input');
  f.put(join(f.misplaced, 'nested/example.ts'), 'nested');
  f.put(join(f.app, '@/unrelated.txt'), 'keep');
  assert.equal(repairTemplatePaths(f.app, f.root), 3);
  assert.equal(readFileSync(join(f.target, 'button.tsx'), 'utf8'), 'button');
  assert.equal(readFileSync(join(f.target, 'input.tsx'), 'utf8'), 'input');
  assert.equal(
    readFileSync(join(f.target, 'nested/example.ts'), 'utf8'),
    'nested',
  );
  assert.equal(readFileSync(join(f.app, '@/unrelated.txt'), 'utf8'), 'keep');
  assert.equal(existsSync(f.misplaced), false);
  assert.equal(existsSync(f.workspaceMisplaced), false);
  assert.equal(repairTemplatePaths(f.app, f.root), 0);
});
test('conflicting components abort without overwriting or deleting source files', (t) => {
  const f = fixture(t);
  f.put(join(f.misplaced, 'button.tsx'), 'generated');
  f.put(join(f.misplaced, 'input.tsx'), 'input');
  f.put(join(f.target, 'button.tsx'), 'custom');
  assert.throws(
    () => repairTemplatePaths(f.app, f.root),
    /Conflicting generated components/,
  );
  assert.equal(readFileSync(join(f.target, 'button.tsx'), 'utf8'), 'custom');
  assert.equal(
    readFileSync(join(f.misplaced, 'button.tsx'), 'utf8'),
    'generated',
  );
  assert.equal(existsSync(join(f.target, 'input.tsx')), false);
});
test('identical duplicates are merged without changing destination content', (t) => {
  const f = fixture(t);
  for (const d of [f.misplaced, f.workspaceMisplaced, f.target])
    f.put(join(d, 'button.tsx'), 'same');
  assert.equal(repairTemplatePaths(f.app, f.root), 1);
  assert.equal(readFileSync(join(f.target, 'button.tsx'), 'utf8'), 'same');
  assert.equal(existsSync(f.misplaced), false);
  assert.equal(existsSync(f.workspaceMisplaced), false);
});
