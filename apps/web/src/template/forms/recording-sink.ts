/** Browser recording chunks are already encoded. Never buffer the whole recording
 * in JS when writing to a user-selected file. If the disk cannot keep up, abort
 * rather than drop frames or silently switch to memory. */
export type RecordingWriter = {
  write: (chunk: Blob) => Promise<void>;
  close: () => Promise<void>;
  abort: (reason?: unknown) => Promise<void>;
};
export class RecordingSink {
  private chain = Promise.resolve();
  private queued = 0;
  private failure: unknown;
  private failed = false;
  private closing = false;
  private aborted = false;
  private size = 0;
  private writer: RecordingWriter;
  private maxPendingBytes: number;
  private maxBytes?: number;
  constructor(
    writer: RecordingWriter,
    maxPendingBytes: number,
    maxBytes?: number,
  ) {
    this.writer = writer;
    this.maxPendingBytes = maxPendingBytes;
    this.maxBytes = maxBytes;
    if (
      !Number.isSafeInteger(maxPendingBytes) ||
      maxPendingBytes <= 0 ||
      (maxBytes !== undefined &&
        (!Number.isSafeInteger(maxBytes) || maxBytes <= 0))
    )
      throw new Error('Invalid recording limits');
  }
  get bytes() {
    return this.size;
  }
  get pendingBytes() {
    return this.queued;
  }
  push(chunk: Blob): Promise<void> {
    if (this.closing || this.aborted || this.failed)
      return Promise.reject(
        this.failure ?? new Error('Recording sink is closed'),
      );
    if (!chunk.size) return Promise.resolve();
    if (this.maxBytes !== undefined && this.size + chunk.size > this.maxBytes)
      return this.fail(new Error('Recording exceeded the size limit'));
    if (this.queued + chunk.size > this.maxPendingBytes)
      return this.fail(
        new Error(
          'Storage cannot keep up with recording; pending byte limit exceeded',
        ),
      );
    this.size += chunk.size;
    this.queued += chunk.size;
    const operation = this.chain.then(async () => {
      try {
        if (this.failed) throw this.failure;
        if (this.aborted) throw new Error('Recording cancelled');
        await this.writer.write(chunk);
      } catch (error) {
        this.failed = true;
        this.failure = error;
        throw error;
      } finally {
        this.queued -= chunk.size;
      }
    });
    this.chain = operation.catch(() => {});
    return operation;
  }
  private fail(error: Error): Promise<void> {
    this.failed = true;
    this.failure = error;
    return Promise.reject(error);
  }
  async finish() {
    if (this.closing || this.aborted)
      throw new Error('Recording sink is closed');
    this.closing = true;
    await this.chain;
    if (this.failed || this.aborted) {
      await this.abort().catch(() => {});
      throw this.failure ?? new Error('Recording cancelled');
    }
    try {
      await this.writer.close();
    } catch (e) {
      await this.abort(e).catch(() => {});
      throw e;
    }
  }
  async abort(reason?: unknown) {
    if (this.aborted) return;
    this.aborted = true;
    await this.chain;
    await this.writer.abort(reason);
  }
}
export type RecordingSettings = {
  mimeType: string;
  width: number;
  height: number;
  frameRate: number;
  videoBitsPerSecond: number;
  audioBitsPerSecond: number;
  echoCancellation: boolean;
  noiseSuppression: boolean;
  autoGainControl: boolean;
};
export const defaultRecordingSettings: RecordingSettings = {
  mimeType: '',
  width: 1280,
  height: 720,
  frameRate: 30,
  videoBitsPerSecond: 2500000,
  audioBitsPerSecond: 128000,
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};
export function recorderCandidates(
  video: boolean,
  supports: (mime: string) => boolean,
) {
  return (
    video
      ? [
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm',
          'video/mp4',
        ]
      : [
          'audio/webm;codecs=opus',
          'audio/webm',
          'audio/mp4',
          'audio/ogg;codecs=opus',
        ]
  ).filter(supports);
}
export function recordingExtension(mime: string, video: boolean) {
  return mime.includes('mp4')
    ? video
      ? 'mp4'
      : 'm4a'
    : mime.includes('ogg')
      ? 'ogg'
      : 'webm';
}
export function buildCaptureConstraints(
  settings: RecordingSettings,
  mode: 'camera' | 'microphone' | 'screen',
  camera: string,
  mic: string,
) {
  for (const key of [
    'width',
    'height',
    'frameRate',
    'videoBitsPerSecond',
    'audioBitsPerSecond',
  ] as const)
    if (!Number.isSafeInteger(settings[key]) || settings[key] <= 0)
      throw new Error(`Invalid ${key}`);
  const audio: MediaTrackConstraints = {
    echoCancellation: settings.echoCancellation,
    noiseSuppression: settings.noiseSuppression,
    autoGainControl: settings.autoGainControl,
    ...(mic && mode !== 'screen' ? { deviceId: { exact: mic } } : {}),
  };
  const video: MediaTrackConstraints = {
    width: { ideal: settings.width },
    height: { ideal: settings.height },
    frameRate: { ideal: settings.frameRate },
    ...(camera && mode === 'camera' ? { deviceId: { exact: camera } } : {}),
  };
  return { video: mode === 'microphone' ? false : video, audio };
}
