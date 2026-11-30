import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cameraChoices,
  cameraConstraints,
  cameraTrackLabel,
  detectorFrameSize,
  projectLiveResult,
  scheduleVideoFrame,
  waitForVideoFrame,
} from './camera.ts';
import type { FrameResult } from './model.ts';

test('camera capture is video-only, uses ideal resolution and exact chosen device', () => {
  assert.deepEqual(cameraConstraints('usb-camera', '1920x1080', 60), {
    audio: false,
    video: {
      width: { ideal: 1920 },
      height: { ideal: 1080 },
      frameRate: { ideal: 60, max: 60 },
      deviceId: { exact: 'usb-camera' },
    },
  });
  assert.deepEqual(cameraConstraints('', '1280x720', 30).video, {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    frameRate: { ideal: 30, max: 30 },
    facingMode: { ideal: 'environment' },
  });
  assert.throws(() => cameraConstraints('', '1280x720', 0));
  assert.equal(
    cameraTrackLabel({
      getSettings: () => ({ width: 1920, height: 1080, frameRate: 29.97002 }),
    }),
    '1920 × 1080 · 30 FPS',
  );
});
test('camera list does not include microphones, unnamed hidden IDs or duplicates', () => {
  const input = [
    { kind: 'videoinput', deviceId: 'one', label: '' },
    { kind: 'audioinput', deviceId: 'mic', label: 'Mic' },
    { kind: 'videoinput', deviceId: 'one', label: 'Duplicate' },
    { kind: 'videoinput', deviceId: 'two', label: 'USB' },
    { kind: 'videoinput', deviceId: '', label: '' },
  ] as const;
  assert.deepEqual(cameraChoices(input, 'Camera'), [
    { value: 'one', label: 'Camera 1' },
    { value: 'two', label: 'USB' },
  ]);
});
test('live detector avoids full preview pixel transfer and projects results back exactly', () => {
  const size = detectorFrameSize(1920, 1080, 320);
  assert.deepEqual(size, { width: 320, height: 180 });
  assert.deepEqual(detectorFrameSize(1080, 1920, 640), {
    width: 360,
    height: 640,
  });
  assert.deepEqual(detectorFrameSize(64, 48, 320), { width: 64, height: 48 });
  const frame: FrameResult = {
    width: 320,
    height: 180,
    detections: [
      {
        id: '1',
        label: 'sheep',
        score: 0.7,
        box: { x: 10, y: 20, width: 30, height: 40 },
      },
    ],
    inferenceMs: 12,
    backend: 'GPU',
    execution: 'worker',
  };
  const actual = projectLiveResult(frame, 1920, 1080);
  assert.deepEqual(actual.detections[0]?.box, {
    x: 60,
    y: 120,
    width: 180,
    height: 240,
  });
  assert.equal(actual.inferenceMs, 12);
  assert.equal(frame.detections[0]?.box.x, 10);
  assert.throws(() => projectLiveResult(frame, 0, 1080));
});
test('decoded frame scheduler uses one callback, cancellation prevents stale ticks', async () => {
  let cb: VideoFrameRequestCallback | undefined,
    count = 0,
    cancelled = 0;
  const fake = {
    requestVideoFrameCallback(fn: VideoFrameRequestCallback) {
      cb = fn;
      return 4;
    },
    cancelVideoFrameCallback(id: number) {
      assert.equal(id, 4);
      cancelled++;
    },
  };
  await new Promise<void>((resolve) => {
    scheduleVideoFrame(fake, 0, () => {
      count++;
      resolve();
    });
    setTimeout(() => cb?.(0, {} as VideoFrameCallbackMetadata), 10);
  });
  assert.equal(count, 1);
  cb?.(0, {} as VideoFrameCallbackMetadata);
  assert.equal(count, 1);
  assert.ok(cancelled >= 1);
  const cancel = scheduleVideoFrame(fake, 0, () => count++);
  cancel();
  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.equal(count, 1);
});
test('camera readiness waits for an actual frame and aborts when source changes', async () => {
  class FakeVideo extends EventTarget {
    readyState = 0;
    videoWidth = 0;
    videoHeight = 0;
  }
  const fake = new FakeVideo();
  const controller = new AbortController();
  const pending = waitForVideoFrame(
    fake as unknown as HTMLVideoElement,
    controller.signal,
    500,
  );
  fake.readyState = 2;
  fake.videoWidth = 640;
  fake.videoHeight = 480;
  fake.dispatchEvent(new Event('loadeddata'));
  await pending;
  const stalled = new FakeVideo();
  const pending2 = waitForVideoFrame(
    stalled as unknown as HTMLVideoElement,
    controller.signal,
    500,
  );
  controller.abort();
  await assert.rejects(pending2, { name: 'AbortError' });
});
