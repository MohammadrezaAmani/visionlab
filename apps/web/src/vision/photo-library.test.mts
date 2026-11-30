import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createLibrary,
  photoDigest,
  duplicateGroups,
  reattachPhotos,
  pendingPhotos,
  planPhotoCopies,
  copyPhotos,
  portableName,
} from './photo-library.ts';
import {
  selectPhotos,
  runPhotoCatalog,
  type CompletePhoto,
} from './photo-catalog.ts';
const opts = {
  model: 'lite2',
  backend: 'CPU' as const,
  confidence: 0.25,
  classificationConfidence: 0.15,
  edge: 1280,
  classification: true,
  faces: false,
};
function file(path: string, contents: string) {
  const f = new File([contents], path.split('/').at(-1)!, {
    type: 'image/jpeg',
    lastModified: 123,
  });
  Object.defineProperty(f, 'webkitRelativePath', { value: path });
  return f;
}
async function fixture() {
  const entries = selectPhotos([
    file('root/a/x.jpg', 'abc'),
    file('root/b/x.jpg', 'abc'),
    file('root/c.jpg', 'xyz'),
  ]);
  const library = createLibrary(entries, opts);
  const rows: CompletePhoto[] = await Promise.all(
    entries.map(async (e) => ({
      path: e.path,
      bytes: e.file.size,
      modified: e.file.lastModified,
      status: 'complete',
      sha256: await photoDigest(e.file),
      width: 10,
      height: 10,
      tags: [
        {
          label: e.path.includes('/a/') ? 'CON' : 'con',
          score: 0.9,
          source: 'object',
        },
      ],
      faces: [],
      model: 'lite2',
      backend: 'CPU',
      inferenceMs: 1,
    })),
  );
  return { entries, library, rows };
}
test('identical byte contents across folders group; unrelated bytes do not; exact SHA-256', async () => {
  const { rows } = await fixture();
  assert.equal(
    rows[0]!.sha256,
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  );
  assert.deepEqual(duplicateGroups(rows), [['root/a/x.jpg', 'root/b/x.jpg']]);
});
test('reattach rejects changed bytes even when path, size and time match; pending only for same non-face catalog', async () => {
  const { entries, library, rows } = await fixture(),
    controller = new AbortController();
  const replaced = selectPhotos([
    file('root/a/x.jpg', 'bad'),
    entries[1]!.file,
    entries[2]!.file,
  ]);
  const result = await reattachPhotos(
    library,
    rows.slice(0, 2),
    replaced,
    controller.signal,
  );
  assert.deepEqual(result.rejected, ['root/a/x.jpg']);
  assert.deepEqual(
    pendingPhotos(library, rows.slice(0, 2), result.accepted).map(
      (x) => x.path,
    ),
    ['root/c.jpg'],
  );
  assert.deepEqual(
    pendingPhotos(
      { ...library, settings: { ...opts, faces: true } },
      [],
      entries,
    ),
    [],
  );
});
test('safe categorized export names, same name/case/reserved names do not collide, missing sources reported', async () => {
  const { entries, rows } = await fixture();
  const plan = planPhotoCopies(rows, entries.slice(0, 2));
  assert.deepEqual(plan.missing, ['root/c.jpg']);
  assert.equal(plan.items.length, 2);
  assert.notEqual(
    plan.items[0]!.destination.toLowerCase(),
    plan.items[1]!.destination.toLowerCase(),
  );
  assert.ok(plan.items[0]!.destination.startsWith('_CON/'));
  assert.equal(portableName('../a/b'), '.._a_b');
  assert.equal(portableName('NUL.txt'), '_NUL.txt');
});
test('copy checks bytes again, writes only verified originals and records failed copies in manifest', async () => {
  const { entries, rows } = await fixture();
  const { items } = planPhotoCopies(rows, entries);
  items[0]!.file = file('root/a/x.jpg', 'bad');
  const written = new Map<string, string>(),
    signal = new AbortController().signal;
  const result = await copyPhotos(
    items,
    async (path, blob) => {
      written.set(path, await blob.text());
    },
    signal,
    () => {},
  );
  assert.equal(result.completed.length, 2);
  assert.equal(result.failed.length, 1);
  assert.equal(written.has(items[0]!.destination), false);
  assert.equal(written.get(items[1]!.destination), 'abc');
  assert.equal(JSON.parse(written.get('catalog.json')!).failed.length, 1);
});
test('catalog processing waits for committed row and stops if storage fails', async () => {
  const { entries, rows } = await fixture();
  let calls = 0;
  await assert.rejects(
    runPhotoCatalog(
      entries,
      new AbortController().signal,
      async () => rows[calls++]!,
      async () => {
        throw Error('quota');
      },
    ),
    /quota/,
  );
  assert.equal(calls, 1);
});

test('similar photo candidates use visual distance and aspect ratio, while exact duplicates require SHA-256', async () => {
  const { rows } = await fixture();
  const { similarPhotoPaths } = await import('./photo-library.ts');
  const a = { ...rows[0]!, visualHash: '0000000000000000' },
    b = { ...rows[1]!, visualHash: '0000000000000003' },
    c = { ...rows[2]!, visualHash: '0000000000000003', height: 20 };
  assert.deepEqual(similarPhotoPaths([a, b, c], a), [b.path]);
});
test('sort by actual capture month and camera, never file modified date', async () => {
  const { entries, rows } = await fixture();
  const a = {
    ...rows[0]!,
    metadata: { capturedAt: '2025-07-01T14:30:00', camera: 'Model 1' },
  };
  assert.ok(
    planPhotoCopies(
      [a, rows[1]!],
      entries,
      'date',
    ).items[0]!.destination.startsWith('2025-07/'),
  );
  assert.ok(
    planPhotoCopies(
      [rows[1]!],
      entries,
      'date',
    ).items[0]!.destination.startsWith('unknown-date/'),
  );
  assert.ok(
    planPhotoCopies([a], entries, 'camera').items[0]!.destination.startsWith(
      'Model 1/',
    ),
  );
});
