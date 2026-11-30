import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FileScheduler } from './file-scheduler.ts';
import { recoverQueue, queueArchiveFingerprint } from './queue-archive.ts';
import {
  RecordingSink,
  buildCaptureConstraints,
  defaultRecordingSettings,
  recorderCandidates,
  recordingExtension,
} from './recording-sink.ts';

test('queue restoration preserves identity and completed results, restarts interrupted jobs explicitly', async () => {
  const file = new File(['test'], 'test.txt', { lastModified: 10 });
  const jobs = [
    {
      id: 'a',
      file,
      status: 'running' as const,
      attempts: 1,
      priority: 2,
      progress: 0.4,
    },
    {
      id: 'b',
      file,
      status: 'done' as const,
      attempts: 1,
      priority: 0,
      progress: 1,
      result: 'hash',
    },
  ];
  const restored = recoverQueue(jobs);
  assert.equal(restored[0]!.status, 'ready');
  assert.equal(restored[0]!.progress, 0);
  assert.equal(restored[1]!.result, 'hash');
  assert.throws(() => recoverQueue([jobs[0]!, jobs[0]!]));
  let calls = 0;
  const queue = new FileScheduler<File>(async () => {
    calls++;
    return 'new hash';
  }, 1);
  queue.restore(jobs);
  assert.equal(calls, 0);
  assert.throws(() => queue.restore(jobs));
  queue.start();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(calls, 1);
  assert.equal(queue.getSnapshot()[0]!.attempts, 2);
  assert.equal(queue.getSnapshot()[0]!.result, 'new hash');
  assert.equal(queue.getSnapshot()[1]!.result, 'hash');
  assert.equal(
    queueArchiveFingerprint(jobs),
    queueArchiveFingerprint(jobs.map((j) => ({ ...j, progress: 0.8 }))),
  );
  assert.notEqual(
    queueArchiveFingerprint(jobs),
    queueArchiveFingerprint(restored),
  );
  queue.dispose();
});
test('recording sink serializes actual Blob writes and commits only after final chunk', async () => {
  const chunks: string[] = [];
  let closed = false,
    inflight = 0;
  const sink = new RecordingSink(
    {
      async write(chunk) {
        assert.equal(++inflight, 1);
        await new Promise((r) => setTimeout(r, 1));
        chunks.push(await chunk.text());
        inflight--;
      },
      async close() {
        closed = true;
      },
      async abort() {
        assert.fail('unexpected abort');
      },
    },
    32,
  );
  const a = sink.push(new Blob(['one'])),
    b = sink.push(new Blob(['two']));
  assert.equal(sink.pendingBytes, 6);
  await sink.finish();
  await Promise.all([a, b]);
  assert.deepEqual(chunks, ['one', 'two']);
  assert.equal(sink.bytes, 6);
  assert.equal(sink.pendingBytes, 0);
  assert.equal(closed, true);
  await assert.rejects(sink.push(new Blob(['late'])));
});
test('recording sink rejects slow storage overflow and file limit without committing partial file', async () => {
  let aborted = 0,
    closed = 0;
  const writer = {
    async write() {},
    async close() {
      closed++;
    },
    async abort() {
      aborted++;
    },
  };
  const sink = new RecordingSink(writer, 4);
  const first = sink.push(new Blob(['1234']));
  void first.catch(() => {});
  await assert.rejects(sink.push(new Blob(['5'])), /pending byte limit/);
  await assert.rejects(sink.finish());
  assert.equal(aborted, 1);
  assert.equal(closed, 0);
  const limited = new RecordingSink(writer, 16, 3);
  await limited.push(new Blob(['abc']));
  await assert.rejects(limited.push(new Blob(['d'])), /size limit/);
  await assert.rejects(limited.finish());
  assert.equal(aborted, 2);
  assert.equal(closed, 0);
});
test('recording disk write and close failures are surfaced and abort the transaction', async () => {
  let aborted = 0;
  const sink = new RecordingSink(
    {
      async write() {
        throw new Error('quota');
      },
      async close() {
        assert.fail('must not commit');
      },
      async abort() {
        aborted++;
      },
    },
    32,
  );
  await assert.rejects(sink.push(new Blob(['x'])), /quota/);
  await assert.rejects(sink.finish(), /quota/);
  assert.equal(aborted, 1);
  const second = new RecordingSink(
    {
      async write() {},
      async close() {
        throw new Error('disk full');
      },
      async abort() {
        aborted++;
      },
    },
    32,
  );
  await second.push(new Blob(['x']));
  await assert.rejects(second.finish(), /disk full/);
  assert.equal(aborted, 2);
});
test('capture constraints preserve device choice, screen constraints omit device IDs and codec candidates are supported', () => {
  const settings = {
    ...defaultRecordingSettings,
    width: 1920,
    height: 1080,
    frameRate: 60,
    echoCancellation: false,
  };
  const camera = buildCaptureConstraints(settings, 'camera', 'cam', 'mic');
  assert.deepEqual(camera.video, {
    width: { ideal: 1920 },
    height: { ideal: 1080 },
    frameRate: { ideal: 60 },
    deviceId: { exact: 'cam' },
  });
  assert.equal(camera.audio.echoCancellation, false);
  assert.deepEqual(camera.audio.deviceId, { exact: 'mic' });
  assert.equal(
    buildCaptureConstraints(settings, 'microphone', '', 'mic').video,
    false,
  );
  assert.equal(
    'deviceId' in
      buildCaptureConstraints(settings, 'screen', 'cam', 'mic').audio,
    false,
  );
  assert.throws(() =>
    buildCaptureConstraints({ ...settings, frameRate: 0 }, 'camera', '', ''),
  );
  assert.deepEqual(
    recorderCandidates(true, (m) => m === 'video/mp4'),
    ['video/mp4'],
  );
  assert.equal(recordingExtension('audio/mp4', false), 'm4a');
});
