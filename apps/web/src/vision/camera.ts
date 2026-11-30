import { fitDimensions, type FrameResult } from './model.ts';

export const cameraSizes = [
  '640x480',
  '1280x720',
  '1920x1080',
  '3840x2160',
] as const;
export type CameraSize = (typeof cameraSizes)[number];
export function cameraConstraints(
  deviceId: string,
  size: CameraSize,
  fps: number,
): MediaStreamConstraints {
  const [width, height] = size.split('x').map(Number);
  if (
    !cameraSizes.includes(size) ||
    !width ||
    !height ||
    ![15, 30, 60].includes(fps)
  )
    throw new Error('Invalid camera configuration');
  return {
    audio: false,
    video: {
      width: { ideal: width },
      height: { ideal: height },
      frameRate: { ideal: fps, max: fps },
      ...(deviceId
        ? { deviceId: { exact: deviceId } }
        : { facingMode: { ideal: 'environment' } }),
    },
  };
}
export function cameraChoices(
  devices: readonly Pick<MediaDeviceInfo, 'kind' | 'deviceId' | 'label'>[],
  label: string,
) {
  const seen = new Set<string>();
  return devices
    .filter(
      (d) =>
        d.kind === 'videoinput' &&
        d.deviceId &&
        !seen.has(d.deviceId) &&
        seen.add(d.deviceId),
    )
    .map((d, i) => ({
      value: d.deviceId,
      label: d.label || `${label} ${i + 1}`,
    }));
}
export function cameraTrackLabel(track: Pick<MediaStreamTrack, 'getSettings'>) {
  const { width, height, frameRate } = track.getSettings();
  return width && height
    ? `${width} × ${height}${frameRate ? ` · ${Math.round(frameRate * 10) / 10} FPS` : ''}`
    : '';
}
/** A camera can resolve play() before it has produced a usable decoded frame. */
export function waitForVideoFrame(
  video: HTMLVideoElement,
  signal: AbortSignal,
  timeout = 10000,
) {
  return new Promise<void>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cleanup = () => {
      if (timer !== undefined) clearTimeout(timer);
      video.removeEventListener('loadeddata', ready);
      video.removeEventListener('canplay', ready);
      video.removeEventListener('error', fail);
      signal.removeEventListener('abort', abort);
    };
    const done = (error?: Error) => {
      cleanup();
      error ? reject(error) : resolve();
    };
    const ready = () => {
      if (
        video.readyState >= 2 &&
        video.videoWidth > 0 &&
        video.videoHeight > 0
      )
        done();
    };
    const fail = () => done(new Error('Camera video is unavailable'));
    const abort = () => done(new DOMException('Cancelled', 'AbortError'));
    if (signal.aborted) return abort();
    video.addEventListener('loadeddata', ready);
    video.addEventListener('canplay', ready);
    video.addEventListener('error', fail);
    signal.addEventListener('abort', abort, { once: true });
    timer = setTimeout(
      () => done(new Error('Camera did not produce a video frame')),
      timeout,
    );
    ready();
  });
}
/** At most one decoded frame callback is outstanding. A timeout fallback is
 * necessary for engines that suspend callbacks on offscreen video elements. */
export function scheduleVideoFrame(
  video: Pick<
    HTMLVideoElement,
    'requestVideoFrameCallback' | 'cancelVideoFrameCallback'
  >,
  delay: number,
  callback: () => void,
) {
  const wait = Math.max(0, delay),
    due = performance.now() + wait;
  let cancelled = false,
    fired = false,
    id: number | undefined,
    watchdog: ReturnType<typeof setTimeout> | undefined;
  const fire = () => {
    if (cancelled || fired) return;
    fired = true;
    if (id !== undefined) video.cancelVideoFrameCallback?.(id);
    if (watchdog !== undefined) clearTimeout(watchdog);
    callback();
  };
  const next = () => {
    if (cancelled || fired) return;
    try {
      id = video.requestVideoFrameCallback(() => {
        if (performance.now() >= due) fire();
        else next();
      });
    } catch {
      /* watchdog runs at the scheduled deadline */
    }
  };
  if (typeof video.requestVideoFrameCallback === 'function') {
    watchdog = setTimeout(fire, wait + 50);
    next();
  } else watchdog = setTimeout(fire, Math.max(1, wait));
  return () => {
    cancelled = true;
    if (id !== undefined) video.cancelVideoFrameCallback?.(id);
    if (watchdog !== undefined) clearTimeout(watchdog);
  };
}
/** Preserve the exact captured frame for display/export, while transferring
 * only the detector's useful pixel budget. The model sees the same frame. */
export function detectorFrameSize(
  width: number,
  height: number,
  modelEdge: number,
) {
  return fitDimensions(width, height, modelEdge);
}
export function projectLiveResult(
  row: FrameResult,
  width: number,
  height: number,
): FrameResult {
  if (
    ![row.width, row.height, width, height].every(
      (v) => Number.isFinite(v) && v > 0,
    )
  )
    throw new Error('Invalid live frame dimensions');
  if (row.width === width && row.height === height) return row;
  const sx = width / row.width,
    sy = height / row.height;
  return {
    ...row,
    width,
    height,
    detections: row.detections.map((d) => ({
      ...d,
      box: {
        x: d.box.x * sx,
        y: d.box.y * sy,
        width: d.box.width * sx,
        height: d.box.height * sy,
      },
    })),
  };
}
