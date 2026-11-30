import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  consumeVideoSamples,
  validateVideoRange,
  type VideoCheckpoint,
} from './video-analysis.ts';
function fixture(times: number[]) {
  const closed: number[] = [];
  async function* frames() {
    for (const [i, timestamp] of times.entries())
      yield {
        timestamp,
        displayWidth: 100,
        displayHeight: 50,
        close: () => closed.push(i),
      };
  }
  return { closed, frames: frames() };
}
test('validates user range and consumes each presentation sample sequentially, including duplicate timestamps', async () => {
  const f = fixture([10, 10.5, 10.5, 11, 12]),
    times: number[] = [],
    progress: VideoCheckpoint[] = [];
  assert.throws(() => validateVideoRange(2, 1, 5));
  assert.deepEqual(validateVideoRange(0, 2, 2), { start: 0, end: 2 });
  let active = 0;
  const count = await consumeVideoSamples(f.frames, {
    origin: 10,
    start: 0,
    end: 2,
    signal: new AbortController().signal,
    process: async (_, time) => {
      assert.equal(active++, 0);
      await Promise.resolve();
      active--;
      times.push(time);
    },
    onProgress: (p) => progress.push(p),
  });
  assert.equal(count, 4);
  assert.deepEqual(times, [0, 0.5, 0.5, 1]);
  assert.equal(progress[2]?.occurrence, 2);
  assert.deepEqual(f.closed, [0, 1, 2, 3, 4]);
});
test('resume skips only already committed samples and abort releases the in-flight frame', async () => {
  const controller = new AbortController(),
    f = fixture([10.5, 10.5, 11, 12]),
    seen: number[] = [],
    progress: VideoCheckpoint[] = [];
  await assert.rejects(
    () =>
      consumeVideoSamples(f.frames, {
        origin: 10,
        start: 0,
        end: 3,
        resume: { timestamp: 0.5, occurrence: 1, processed: 2 },
        signal: controller.signal,
        process: async (_, t) => {
          seen.push(t);
        },
        onProgress: (p) => {
          progress.push(p);
          controller.abort();
        },
      }),
    { name: 'AbortError' },
  );
  assert.deepEqual(seen, [0.5]);
  assert.equal(progress[0]?.processed, 3);
  assert.deepEqual(f.closed, [0, 1]);
});
test('inference failure releases sample without publishing checkpoint', async () => {
  const f = fixture([0, 1]);
  await assert.rejects(
    () =>
      consumeVideoSamples(f.frames, {
        origin: 0,
        start: 0,
        end: 2,
        signal: new AbortController().signal,
        process: async () => {
          throw Error('failed');
        },
        onProgress: () => assert.fail('invalid checkpoint'),
      }),
    /failed/,
  );
  assert.deepEqual(f.closed, [0]);
});
