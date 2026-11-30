import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ObjectHistory, historyCSV } from './tracking.ts';
import type { Detection } from './model.ts';
const d = (x: number, label = 'car', score = 0.9): Detection => ({
  id: 'raw',
  label,
  score,
  box: { x, y: 20, width: 20, height: 20 },
});
test('stable IDs across reorder, motion and resolution changes', () => {
  const h = new ObjectHistory();
  const a = h.update([d(10), d(70)], 0, 100, 100, 0.35);
  const b = h.update([d(66), d(14)], 0.2, 100, 100, 0.35);
  assert.deepEqual(
    b.map((x) => x.id),
    [a[1]!.id, a[0]!.id],
  );
  const c = h.update(
    [{ ...d(36), box: { x: 36, y: 40, width: 40, height: 40 } }],
    0.4,
    200,
    200,
    0.35,
  );
  assert.equal(c[0]!.id, a[0]!.id);
  assert.equal(h.summaries().length, 2);
  assert.equal(h.observations(a[0]!.id).length, 3);
});
test('missing, reacquired, expired; never reuses ended ID', () => {
  const h = new ObjectHistory(1);
  const id = h.update([d(10)], 0, 100, 100, 0.35)[0]!.id;
  h.update([], 0.5, 100, 100, 0.35);
  assert.equal(h.summaries()[0]!.status, 'missing');
  assert.equal(h.update([d(10)], 0.9, 100, 100, 0.35)[0]!.id, id);
  h.update([], 2, 100, 100, 0.35);
  assert.equal(h.summaries()[0]!.status, 'ended');
  assert.notEqual(h.update([d(10)], 2.1, 100, 100, 0.35)[0]!.id, id);
});
test('threshold and category preserve separate identities, one-to-one association', () => {
  const h = new ObjectHistory();
  h.update([d(10), d(10, 'dog'), d(10, 'car', 0.1)], 0, 100, 100, 0.35);
  const r = h.update([d(10), d(10), d(10, 'dog')], 0.1, 100, 100, 0.35);
  assert.equal(new Set(r.map((d) => d.id)).size, 3);
  assert.equal(h.summaries().length, 3);
});
test('seek segments retain history; reset clears source', () => {
  const h = new ObjectHistory();
  h.update([d(10)], 5, 100, 100, 0.35);
  h.discontinuity();
  h.update([d(10)], 1, 100, 100, 0.35);
  assert.deepEqual(
    h.summaries().map((s) => [s.id, s.segment, s.status]),
    [
      ['1', 1, 'ended'],
      ['2', 2, 'visible'],
    ],
  );
  assert.equal(h.export()[0]!.observations[0]!.time, 5);
  assert.match(historyCSV(h.summaries()), /1,"car",1,5,5,1,0.9,ended/);
  h.reset();
  assert.deepEqual(h.summaries(), []);
});
test('duplicate timestamps do not inflate history and invalid input rejected', () => {
  const h = new ObjectHistory();
  h.update([d(10)], 0, 100, 100, 0.35);
  assert.deepEqual(h.update([d(10)], 0, 100, 100, 0.35), []);
  assert.equal(h.summaries()[0]!.hits, 1);
  assert.throws(() => h.update([], 1, 0, 100, 0.35));
});

import { replayHistory, type HistoryEvent } from './history-store.ts';
test('persisted event replay reconstructs track IDs, segments and observations', () => {
  const events: HistoryEvent[] = [
    {
      kind: 'frame',
      time: 0,
      width: 100,
      height: 100,
      threshold: 0.35,
      detections: [d(10), d(70)],
    },
    {
      kind: 'frame',
      time: 0.2,
      width: 100,
      height: 100,
      threshold: 0.35,
      detections: [d(68), d(12)],
    },
    { kind: 'break' },
    {
      kind: 'frame',
      time: 0,
      width: 100,
      height: 100,
      threshold: 0.35,
      detections: [d(10)],
    },
  ];
  const restored = replayHistory(JSON.parse(JSON.stringify(events)));
  assert.deepEqual(
    restored.summaries().map((r) => [r.id, r.hits, r.segment, r.status]),
    [
      ['1', 2, 1, 'ended'],
      ['2', 2, 1, 'ended'],
      ['3', 1, 2, 'ended'],
    ],
  );
  assert.deepEqual(
    restored.observations('1').map((r) => r.time),
    [0, 0.2],
  );
});
test('summary-only replay keeps counts and IDs without retaining per-frame observations', () => {
  const events: HistoryEvent[] = Array.from({ length: 100 }, (_, i) => ({
    kind: 'frame',
    time: i / 10,
    width: 100,
    height: 100,
    threshold: 0.35,
    detections: [d(10), d(70)],
  }));
  const full = replayHistory(events),
    summary = replayHistory(events, 'none'),
    selected = replayHistory(events, { track: '2' });
  assert.deepEqual(summary.summaries(), full.summaries());
  assert.equal(summary.observations('1').length, 0);
  assert.equal(selected.observations('1').length, 0);
  assert.equal(selected.observations('2').length, 100);
});
test('image journal snapshots replace old results and preserve manually edited IDs', () => {
  const first = {
    kind: 'image' as const,
    time: 0,
    width: 100,
    height: 100,
    threshold: 0,
    detections: [{ ...d(10), id: '1' }],
  };
  const second = {
    ...first,
    detections: [
      { ...d(30), id: 'manual-1', score: 0, origin: 'manual' as const },
    ],
  };
  const h = replayHistory([first, second]);
  assert.equal(h.summaries().length, 1);
  assert.equal(h.summaries()[0]?.id, 'manual-1');
  assert.equal(h.summaries()[0]?.origin, 'manual');
  assert.equal(h.observations('manual-1')[0]?.origin, 'manual');
});
test('complete video may contain separate samples with the same timestamp; replay retains both with distinct observation keys', () => {
  const event: HistoryEvent = {
    kind: 'frame',
    time: 1,
    width: 100,
    height: 100,
    threshold: 0.35,
    allowEqual: true,
    detections: [d(10)],
  };
  const h = replayHistory([event, event]);
  assert.equal(h.summaries()[0]?.hits, 2);
  assert.deepEqual(
    h.observations('1').map((r) => [r.time, r.sequence]),
    [
      [1, 1],
      [1, 2],
    ],
  );
});
