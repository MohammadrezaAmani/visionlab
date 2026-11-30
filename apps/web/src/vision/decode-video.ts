import {
  Input,
  ALL_FORMATS,
  BlobSource,
  VideoSampleSink,
  type VideoSample,
} from 'mediabunny';
import { consumeVideoSamples, type VideoCheckpoint } from './video-analysis';
/** Imported only on explicit complete-file analysis. Keeps one inference in flight. */
export async function decodeVideo(
  file: File,
  options: {
    start: number;
    end: number;
    resume?: VideoCheckpoint;
    signal: AbortSignal;
    process: (sample: VideoSample, time: number) => Promise<void>;
    onProgress: (checkpoint: VideoCheckpoint) => void;
  },
) {
  const { signal } = options;
  signal.throwIfAborted();
  const input = new Input({
    source: new BlobSource(file),
    formats: ALL_FORMATS,
  });
  let disposed = false;
  const abort = () => {
    if (!disposed) {
      disposed = true;
      input.dispose();
    }
  };
  signal.addEventListener('abort', abort, { once: true });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode()))
      throw new Error('This video codec cannot be decoded on this device');
    signal.throwIfAborted();
    const first = await track.getFirstTimestamp();
    if (!Number.isFinite(first)) throw new Error('Invalid video timestamp');
    const sink = new VideoSampleSink(track);
    const begin = Math.max(
      0,
      first,
      options.resume?.timestamp ?? options.start,
    );
    const end = options.end;
    if (begin >= end) return options.resume?.processed ?? 0;
    return await consumeVideoSamples(sink.samples(begin, end), {
      ...options,
      origin: 0,
    });
  } finally {
    signal.removeEventListener('abort', abort);
    abort();
  }
}
