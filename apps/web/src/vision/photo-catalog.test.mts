import test from 'node:test';
import assert from 'node:assert/strict';
import {
  selectPhotos,
  photoTags,
  FaceGroups,
  runPhotoCatalog,
  filterCatalog,
  editPhotoTags,
  photoCSV,
  photoSidecars,
  type CompletePhoto,
  type PhotoResult,
} from './photo-catalog.ts';
const file = (name: string, path: string, type = 'image/jpeg') => ({
  name,
  webkitRelativePath: path,
  type,
  size: 17,
  lastModified: 123,
});
const data = (path: string): CompletePhoto => ({
  path,
  status: 'complete',
  bytes: 17,
  modified: 123,
  width: 100,
  height: 50,
  tags: [{ label: 'dog', score: 0.8, source: 'object' }],
  faces: [],
  model: 'lite2',
  backend: 'CPU',
  inferenceMs: 5,
});
test('recursive folder selection preserves distinct duplicate filenames and rejects nonimages and unsafe paths', () => {
  const entries = selectPhotos([
    file('a.jpg', 'root/sub/a.jpg'),
    file('a.jpg', 'root/a.jpg'),
    file('a.jpg', 'root/a.jpg'),
    file('x.txt', 'root/x.txt', 'text/plain'),
    file('x.jpg', '../x.jpg'),
    file('a.png', 'root/a.png', ''),
  ]);
  assert.deepEqual(
    entries.map((x) => x.path),
    ['root/a.jpg', 'root/a.png', 'root/sub/a.jpg'],
  );
});
test('tags keep real source scores, discard invalid predictions and preserve manual corrections', () => {
  const tags = photoTags(
    [
      { label: 'Dog', score: 0.8, source: 'object' },
      { label: 'dog', score: 0.9, source: 'classification' },
      { label: 'car', score: 0.1, source: 'object' },
      { label: 'wrong', score: NaN, source: 'classification' },
    ],
    0.25,
  );
  assert.deepEqual(
    tags.map((x) => [x.label, x.score, x.source]),
    [
      ['dog', 0.9, 'classification'],
      ['Dog', 0.8, 'object'],
    ],
  );
  const edited = editPhotoTags({ ...data('a'), tags }, 'dog, beach, beach');
  assert.equal(edited.tags.filter((x) => x.label === 'beach').length, 1);
  assert.equal(edited.tags.find((x) => x.label === 'beach')?.score, null);
  assert.ok(edited.tags.some((x) => x.source === 'classification'));
});
test('anonymous grouping is conservative: one group per face in the same image, unrelated and ambiguous vectors stay separate', () => {
  const groups = new FaceGroups(0.5, 0.08);
  const vec = (a: number, b = 0) =>
    Float32Array.from({ length: 128 }, (_, i) =>
      i === 0 ? a : i === 1 ? b : 0,
    );
  const a = groups.assign('a', [vec(0), vec(0.03)]);
  assert.notEqual(a[0], a[1]);
  const b = groups.assign('b', [vec(0.015)]);
  assert.ok(!a.includes(b[0] ?? null));
  const c = new FaceGroups(0.5, 0.08);
  const one = c.assign('1', [vec(0)]);
  assert.equal(c.assign('2', [vec(0.1)])[0], one[0]);
  assert.notEqual(c.assign('3', [vec(1)])[0], one[0]);
  assert.equal(c.assign('4', [new Float32Array([NaN])])[0], null);
  c.clear();
});
test('folder runner continues after a corrupt image, stops on cancellation, never starts concurrent work', async () => {
  const entries = selectPhotos([
    file('a.jpg', 'r/a.jpg'),
    file('b.jpg', 'r/b.jpg'),
    file('c.jpg', 'r/c.jpg'),
  ]);
  const rows: PhotoResult[] = [];
  let active = 0;
  const c = new AbortController();
  await runPhotoCatalog(
    entries,
    c.signal,
    async (entry) => {
      assert.equal(active++, 0);
      await Promise.resolve();
      active--;
      if (entry.path.endsWith('b.jpg')) throw Error('bad image');
      return data(entry.path);
    },
    (r) => rows.push(r),
  );
  assert.deepEqual(
    rows.map((r) => r.status),
    ['complete', 'failed', 'complete'],
  );
  const cancelled: PhotoResult[] = [];
  await assert.rejects(
    runPhotoCatalog(
      entries,
      c.signal,
      async (entry) => {
        if (entry.path.endsWith('b.jpg')) c.abort();
        return data(entry.path);
      },
      (r) => cancelled.push(r),
    ),
    { name: 'AbortError' },
  );
  assert.equal(cancelled.length, 1);
});
test('filter by tag/group/path; exports escape spreadsheet formulas and XML, preserve nested paths and contain no vectors', () => {
  const a = {
    ...data('root/=a.jpg'),
    tags: [{ label: '<dog>&', score: 0.8, source: 'object' as const }],
    faces: [
      {
        id: 'face-1',
        group: 'group-1',
        score: 0.9,
        box: { x: 0, y: 0, width: 0.2, height: 0.2 },
      },
    ],
  };
  const b = data('root/sub/b.jpg');
  assert.deepEqual(filterCatalog([a, b], 'dog', '', 'group-1'), [a]);
  assert.deepEqual(filterCatalog([a, b], 'sub', '', ''), [b]);
  const xml = photoSidecars([a, b]);
  assert.ok(xml['root/=a.jpg.xmp']?.includes('&lt;dog&gt;&amp;'));
  assert.ok(xml['root/sub/b.jpg.xmp']);
  assert.ok(!JSON.stringify(xml).includes('descriptor'));
  assert.ok(photoCSV([{ ...a, path: '=evil' }]).includes(`"'=evil"`));
});

test('classification and detection thresholds are independent', () => {
  const tags = photoTags(
    [
      { label: 'dog', score: 0.2, source: 'classification' },
      { label: 'cat', score: 0.2, source: 'object' },
    ],
    0.3,
    0.15,
  );
  assert.equal(tags.length, 1);
  assert.equal(tags[0]?.label, 'dog');
  assert.throws(() => photoTags([], 0, -1));
});
