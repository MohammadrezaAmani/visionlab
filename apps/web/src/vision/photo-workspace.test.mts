import assert from 'node:assert/strict';
import test from 'node:test';
import {
  emptyPhotoFilters,
  filterPhotoWorkspace,
  folderFacets,
  childFolders,
  tagFacets,
  photoMetadataFacets,
  scopePhotos,
  selectVisible,
  bulkPhotoTags,
} from './photo-workspace.ts';
import { planPhotoCopies, copyPhotos, photoDigest } from './photo-library.ts';
import {
  photoCSV,
  photoSidecars,
  type CompletePhoto,
  type PhotoResult,
} from './photo-catalog.ts';
const row = (path: string, labels: string[]): CompletePhoto => ({
  path,
  bytes: 3,
  modified: 123,
  status: 'complete',
  width: 10,
  height: 10,
  tags: labels.map((label) => ({ label, source: 'object', score: 0.9 })),
  faces: [],
  model: 'lite2',
  backend: 'CPU',
  inferenceMs: 1,
});
const a = {
    ...row('root/a/x.jpg', ['Cat', 'Pet']),
    metadata: { capturedAt: '2025-03-01T12:00:00', camera: 'A' },
  },
  b = row('root/ab/y.jpg', ['cat']),
  c = row('root/a/nested/z.jpg', []),
  d: PhotoResult = {
    path: 'root/a/bad.png',
    bytes: 2,
    modified: 12,
    status: 'failed',
    error: 'decode',
  };
const rows = [a, b, c, d];
const linked = new Set([a.path, c.path]);
const dup = new Set([a.path, b.path]);
const filter = (patch: Partial<typeof emptyPhotoFilters>) =>
  filterPhotoWorkspace(
    rows,
    { ...emptyPhotoFilters, ...patch },
    linked,
    dup,
    new Set([a.path]),
  );
test('folder facets preserve real nested directories and exclude similarly prefixed siblings', () => {
  assert.deepEqual(
    folderFacets(rows).map((f) => [f.path, f.count]),
    [
      ['root', 4],
      ['root/a', 3],
      ['root/a/nested', 1],
      ['root/ab', 1],
    ],
  );
  assert.deepEqual(
    filter({ folder: 'root/a' }).map((r) => r.path),
    [a.path, c.path, d.path],
  );
  assert.deepEqual(
    childFolders(folderFacets(rows), 'root').map((f) => f.path),
    ['root/a', 'root/ab'],
  );
  assert.deepEqual(
    childFolders(folderFacets(rows), 'root/a').map((f) => f.path),
    ['root/a/nested'],
  );
});
test('multiple tags use normalized exact matching with AND/OR and facet counts deduplicate', () => {
  assert.deepEqual(
    filter({ tags: ['CAT', 'Pet'] }).map((r) => r.path),
    [a.path],
  );
  assert.deepEqual(
    filter({ tags: ['cat', 'pet'], tagMode: 'any' }).map((r) => r.path),
    [a.path, b.path],
  );
  assert.deepEqual(tagFacets(rows), [
    { label: 'Cat', count: 2 },
    { label: 'Pet', count: 1 },
  ]);
});
test('composable filters respect status, missing files, metadata, duplicates and similarity', () => {
  assert.deepEqual(filter({ status: 'untagged' }), [c]);
  assert.deepEqual(filter({ status: 'failed', linked: 'unlinked' }), [d]);
  assert.deepEqual(
    filter({
      date: '2025-03',
      camera: 'A',
      duplicatesOnly: true,
      linked: 'linked',
    }),
    [a],
  );
  assert.deepEqual(filter({ similarTo: a.path }), [a]);
  assert.deepEqual(photoMetadataFacets(rows), {
    dates: ['2025-03'],
    cameras: ['A'],
  });
});
test('select visible never discards hidden selections; every export scope uses the same rows', () => {
  const selected = selectVisible(new Set([b.path]), [a, c], true);
  assert.deepEqual(scopePhotos(rows, [a, c], selected, 'selected'), [a, b, c]);
  assert.deepEqual(scopePhotos(rows, [a, c], selected, 'filtered'), [a, c]);
  assert.deepEqual(scopePhotos(rows, [a, c], selected, 'all'), rows);
  assert.deepEqual([...selectVisible(selected, [a, c], false)], [b.path]);
  assert.ok(
    !photoCSV(scopePhotos(rows, [a], selected, 'filtered')).includes(b.path),
  );
  assert.deepEqual(
    Object.keys(photoSidecars(scopePhotos(rows, [a], selected, 'filtered'))),
    [a.path + '.xmp'],
  );
});
test('bulk editing preserves existing evidence and adds manual tags without inventing confidence', () => {
  const added = bulkPhotoTags(a, 'cat, Trip، trip', 'add');
  assert.equal(added.tags.length, 3);
  assert.deepEqual(added.tags.slice(0, 2), a.tags);
  assert.deepEqual(added.tags[2], {
    label: 'trip',
    source: 'manual',
    score: null,
  });
  assert.deepEqual(
    bulkPhotoTags(added, 'CAT', 'remove').tags.map((t) => t.label),
    ['Pet', 'trip'],
  );
  assert.equal(a.tags.length, 2);
});
async function source(path: string, tags: string[]) {
  const file = new File(['abc'], path.split('/').at(-1)!, {
    lastModified: 123,
    type: 'image/jpeg',
  });
  return {
    entry: { path, file },
    row: { ...row(path, tags), sha256: await photoDigest(file) },
  };
}
test('copy plan preserves actual hierarchy, reports missing files, avoids manifest and case collisions', async () => {
  const x = await source('root/a/x.jpg', ['Cat']),
    y = await source('root/A/y.jpg', ['Pet']),
    z = await source('catalog.json/x.jpg', ['x']);
  const plan = planPhotoCopies(
    [x.row, y.row, z.row, c],
    [x.entry, y.entry, z.entry],
    'folder',
  );
  assert.deepEqual(plan.missing, [c.path]);
  assert.match(plan.items[0]!.destination, /^root\/a\//);
  assert.match(plan.items[1]!.destination, /^root\/A-2\//);
  assert.match(plan.items[2]!.destination, /^catalog\.json-2\//);
});
test('all-tag export intentionally copies into each unique tag folder and writes matching XMP plus real manifest', async () => {
  const x = await source('root/x.jpg', ['Cat', 'cat', 'Pet']);
  const plan = planPhotoCopies([x.row], [x.entry], 'tag-all', true);
  assert.equal(plan.items.length, 2);
  const files = new Map<string, string>();
  const result = await copyPhotos(
    plan.items,
    async (path, blob) => {
      files.set(path, await blob.text());
    },
    new AbortController().signal,
    () => {},
  );
  assert.equal(result.completed.length, 2);
  assert.equal(result.sidecarFailures.length, 0);
  for (const i of plan.items) {
    assert.equal(files.get(i.destination), 'abc');
    assert.match(files.get(i.destination + '.xmp')!, /<rdf:li>Cat<\/rdf:li>/);
    assert.match(files.get(i.destination + '.xmp')!, /<rdf:li>Pet<\/rdf:li>/);
  }
  assert.equal(JSON.parse(files.get('catalog.json')!).completed.length, 2);
});
test('a failed sidecar is reported separately without falsely marking copied image missing', async () => {
  const x = await source('x.jpg', ['Cat']);
  const plan = planPhotoCopies([x.row], [x.entry], 'tag', true);
  const result = await copyPhotos(
    plan.items,
    async (path) => {
      if (path.endsWith('.xmp')) throw Error('write error');
    },
    new AbortController().signal,
    () => {},
  );
  assert.equal(result.completed.length, 1);
  assert.equal(result.failed.length, 0);
  assert.equal(result.sidecarFailures.length, 1);
});

test('file and directory names cannot collide in nested exports, including sidecars', async () => {
  const x = await source('root/x.jpg', ['Cat']),
    y = await source('root/000001-x.jpg/y.jpg', ['Pet']),
    z = await source('root/000001-x.jpg.xmp/z.jpg', ['Pet']);
  const plan = planPhotoCopies(
    [x.row, y.row, z.row],
    [x.entry, y.entry, z.entry],
    'folder',
    true,
  );
  assert.equal(plan.items[0]!.destination, 'root/000001-x.jpg');
  assert.match(plan.items[1]!.destination, /^root\/000001-x\.jpg-2\//);
  assert.match(plan.items[2]!.destination, /^root\/000001-x\.jpg\.xmp-2\//);
});
