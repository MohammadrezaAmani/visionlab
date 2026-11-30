import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  modelOrder,
  crossCheckLabels,
  labelReviewSummary,
  reviewLabelsByRegion,
} from './counter-model-policy.ts';
import { replayHistory } from './history-store.ts';
import { visibleDetections, countClasses, type Detection } from './model.ts';
const d = (
  id: string,
  label: string,
  x: number,
  y: number,
  score = 0.8,
  w = 40,
  h = 40,
): Detection => ({ id, label, score, box: { x, y, width: w, height: h } });
test('image counter automatic prioritizes YOLOX while preserving explicit choices and real target scores', () => {
  assert.deepEqual(modelOrder('auto', 'image', 'counter'), [
    'yolox-s',
    'lite2',
  ]);
  assert.deepEqual(modelOrder('auto', 'image', 'counter', 'sheep'), [
    'yolox-s',
  ]);
  assert.deepEqual(modelOrder('auto', 'image', 'detection'), ['lite2']);
  assert.deepEqual(modelOrder('auto', 'camera', 'counter'), ['lite0']);
  assert.deepEqual(modelOrder('auto', 'video', 'counter'), ['lite0']);
  assert.deepEqual(modelOrder('lite2', 'image', 'counter'), ['lite2']);
});
test('reference can improve a label without adding a single detection or changing threshold behavior', () => {
  const primary = [
    d('1', 'cake', 0, 0, 0.72),
    d('2', 'sports ball', 50, 0, 0.8),
    d('3', 'apple', 100, 0, 0.1),
  ];
  const secondary = [
    d('r1', 'sports ball', 1, 1, 0.8),
    d('r2', 'sports ball', 50, 0, 0.9),
    d('r3', 'sports ball', 200, 0),
    d('r4', 'orange', 100, 0),
  ];
  const reviewed = crossCheckLabels(primary, secondary, 0.25);
  assert.equal(reviewed.length, primary.length);
  assert.deepEqual(
    reviewed.map((r) => [r.id, r.box, r.score]),
    primary.map((r) => [r.id, r.box, r.score]),
  );
  assert.deepEqual(countClasses(visibleDetections(reviewed, 0.25, '')), [
    { label: 'sports ball', count: 2 },
  ]);
  assert.equal(reviewed[0]!.labelEvidence?.primaryLabel, 'cake');
  assert.equal(reviewed[0]!.labelEvidence?.selected, 'reference');
  assert.equal(reviewed[2]!.labelEvidence, undefined);
  assert.deepEqual(labelReviewSummary(reviewed), {
    matched: 2,
    disagreements: 1,
    referenceLabels: 1,
  });
  assert.equal(primary[0]!.label, 'cake');
});
test('weak reference and ambiguous matches do not change primary classes', () => {
  const primary = [d('1', 'cake', 0, 0), d('2', 'dog', 100, 0)];
  const reference = [
    d('r1', 'sports ball', 0, 0, 0.35),
    d('r2', 'cat', 100, 0),
    d('r3', 'horse', 100, 0),
  ];
  const out = crossCheckLabels(primary, reference);
  assert.deepEqual(
    out.map((r) => r.label),
    ['cake', 'dog'],
  );
  assert.deepEqual(labelReviewSummary(out), {
    matched: 1,
    disagreements: 1,
    referenceLabels: 0,
  });
});
test('duplicate same-label references cannot inflate count or block a clear matching label', () => {
  const primary = [d('1', 'cake', 0, 0), d('2', 'cake', 41, 0)];
  const reference = [
    d('r1', 'sports ball', 0, 0),
    d('r2', 'sports ball', 1, 0),
    d('r3', 'sports ball', 41, 0),
    d('r4', 'sports ball', 25, 0),
  ];
  const out = crossCheckLabels(primary, reference);
  assert.equal(out.length, 2);
  assert.deepEqual(
    out.map((r) => r.label),
    ['sports ball', 'sports ball'],
  );
});
test('one reference spanning two nearly identical candidates is not assigned arbitrarily', () => {
  const primary = [d('1', 'cake', 0, 0), d('2', 'cake', 2, 0)];
  const out = crossCheckLabels(primary, [d('r', 'sports ball', 1, 0)]);
  assert.deepEqual(out, primary);
});

test('saved image history preserves both model labels and actual detection confidence', () => {
  const rows = crossCheckLabels(
    [d('1', 'cake', 0, 0, 0.72)],
    [d('r', 'sports ball', 0, 0, 0.85)],
  );
  const history = replayHistory([
    {
      kind: 'frame',
      time: 0,
      width: 200,
      height: 200,
      threshold: 0.25,
      detections: rows,
    },
  ]);
  const track = history.export()[0]!;
  assert.equal(track.label, 'sports ball');
  assert.equal(track.peakScore, 0.72);
  assert.deepEqual(
    track.observations[0]!.labelEvidence,
    rows[0]!.labelEvidence,
  );
});

// Synthetic detector fixtures exercise spatial orchestration, not model accuracy.
test('reference review recovers spatial matches from the native image when whole image is empty', async () => {
  const primary = [
    d('1', 'cake', 10, 10, 0.8, 40, 40),
    d('2', 'cake', 150, 150, 0.8, 40, 40),
    d('3', 'cake', 80, 80, 0.1, 40, 40),
  ];
  const world = primary.slice(0, 2).map((r) => ({
    ...r,
    label: 'sports ball',
    box: {
      x: r.box.x * 3,
      y: r.box.y * 2,
      width: r.box.width * 3,
      height: r.box.height * 2,
    },
  }));
  const calls: import('./model.ts').Box[] = [];
  const reviewed = await reviewLabelsByRegion({
    primary,
    width: 600,
    height: 400,
    outputWidth: 200,
    outputHeight: 200,
    threshold: 0.25,
    isCancelled: () => false,
    detect: async (tile) => {
      calls.push(tile);
      const detections =
        calls.length === 1
          ? []
          : world
              .filter(
                (r) =>
                  r.box.x >= tile.x &&
                  r.box.y >= tile.y &&
                  r.box.x + r.box.width <= tile.x + tile.width &&
                  r.box.y + r.box.height <= tile.y + tile.height,
              )
              .map((r) => ({
                ...r,
                box: { ...r.box, x: r.box.x - tile.x, y: r.box.y - tile.y },
              }));
      return {
        width: tile.width,
        height: tile.height,
        detections,
        inferenceMs: 3,
        backend: 'CPU',
        execution: 'worker',
      };
    },
  });
  assert.ok(calls.length > 1);
  assert.equal(reviewed.passes, calls.length);
  assert.equal(reviewed.inferenceMs, 3 * calls.length);
  assert.deepEqual(
    reviewed.detections.map((r) => r.label),
    ['sports ball', 'sports ball', 'cake'],
  );
  assert.deepEqual(
    reviewed.detections.map((r) => [r.id, r.box, r.score]),
    primary.map((r) => [r.id, r.box, r.score]),
  );
});
test('complete global matches do not trigger extra reference inference', async () => {
  const primary = [d('1', 'cake', 20, 20)];
  let calls = 0;
  const result = await reviewLabelsByRegion({
    primary,
    width: 200,
    height: 200,
    outputWidth: 200,
    outputHeight: 200,
    threshold: 0.25,
    isCancelled: () => false,
    detect: async (tile) => {
      calls++;
      return {
        width: tile.width,
        height: tile.height,
        detections: [d('r', 'sports ball', 20, 20)],
        inferenceMs: 1,
        backend: 'CPU',
        execution: 'worker',
      };
    },
  });
  assert.equal(calls, 1);
  assert.equal(result.detections[0]?.label, 'sports ball');
});
test('regional reference cancellation does not publish partial review', async () => {
  let calls = 0;
  await assert.rejects(
    reviewLabelsByRegion({
      primary: [d('1', 'cake', 20, 20)],
      width: 200,
      height: 200,
      outputWidth: 200,
      outputHeight: 200,
      threshold: 0.25,
      isCancelled: () => calls > 0,
      detect: async (tile) => {
        calls++;
        return {
          width: tile.width,
          height: tile.height,
          detections: [],
          inferenceMs: 1,
          backend: 'CPU',
          execution: 'worker',
        };
      },
    }),
    { name: 'AbortError' },
  );
  assert.equal(calls, 1);
});
