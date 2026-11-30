import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  batchCSV,
  runImageBatch,
  summarizeImage,
  type BatchItem,
} from './image-batch.ts';
import type { FrameResult } from './model.ts';
const f = (name: string) => ({ name, size: 5 });
const result: FrameResult = {
  width: 100,
  height: 50,
  backend: 'GPU',
  execution: 'worker',
  inferenceMs: 15,
  model: 'yolox-s',
  detections: [
    {
      id: '1',
      label: 'sheep',
      score: 0.8,
      box: { x: 0, y: 0, width: 5, height: 5 },
    },
    {
      id: '2',
      label: 'sheep',
      score: 0.1,
      box: { x: 5, y: 0, width: 5, height: 5 },
    },
    {
      id: '3',
      label: 'cow',
      score: 0.8,
      box: { x: 10, y: 0, width: 5, height: 5 },
    },
  ],
};
test('batch uses actual filters, model and count, processes serially and isolates individual bad images', async () => {
  const files = [f('a'), f('bad'), f('a')],
    items: BatchItem[] = [];
  let active = 0;
  const n = await runImageBatch(files, {
    signal: new AbortController().signal,
    process: async (file, i) => {
      assert.equal(active++, 0);
      await Promise.resolve();
      active--;
      if (i === 2) throw Error('decode error');
      return summarizeImage(i, file, result, 0.25, 'sheep');
    },
    onResult: (item) => items.push(item),
  });
  assert.equal(n, 3);
  assert.deepEqual(
    items.map((i) => i.status),
    ['complete', 'failed', 'complete'],
  );
  assert.deepEqual(
    items.map((i) => i.index),
    [1, 2, 3],
  );
  const first = items[0];
  assert.equal(first?.status, 'complete');
  if (first?.status === 'complete') {
    assert.equal(first.count, 1);
    assert.deepEqual(first.groups, [{ label: 'sheep', count: 1 }]);
    assert.equal(first.model, 'yolox-s');
  }
  assert.match(batchCSV(items), /decode error/);
});
test('cancels without marking interrupted image as failed or starting next image', async () => {
  const controller = new AbortController(),
    items: BatchItem[] = [];
  let calls = 0;
  await assert.rejects(
    runImageBatch([f('a'), f('b'), f('c')], {
      signal: controller.signal,
      process: async (file, i) => {
        calls++;
        if (i === 2) {
          controller.abort();
          controller.signal.throwIfAborted();
        }
        return summarizeImage(i, file, result, 0.25, '');
      },
      onResult: (item) => items.push(item),
    }),
    { name: 'AbortError' },
  );
  assert.equal(calls, 2);
  assert.equal(items.length, 1);
});
test('CSV quotes untrusted filenames and neutralizes spreadsheet formulas', () => {
  const csv = batchCSV([
    summarizeImage(1, f('=HYPERLINK("x")'), result, 0.25, ''),
  ]);
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
});

test('cancellation during a resolving inference does not publish an interrupted result', async () => {
  const controller = new AbortController();
  const items: BatchItem[] = [];
  let calls = 0;
  await assert.rejects(
    runImageBatch([f('first'), f('second')], {
      signal: controller.signal,
      process: async (file, index) => {
        calls++;
        controller.abort();
        return summarizeImage(index, file, result, 0.25, '');
      },
      onResult: (item) => items.push(item),
    }),
    { name: 'AbortError' },
  );
  assert.equal(calls, 1);
  assert.deepEqual(items, []);
});
