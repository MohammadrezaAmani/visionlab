/** Presentation-time sequential processing. Every yielded sample is released,
 * including skipped, cancelled, and failed samples. No parallel inference queue. */
export type VideoCheckpoint = {
  timestamp: number;
  occurrence: number;
  processed: number;
};
export type VideoSampleLike = {
  timestamp: number;
  displayWidth: number;
  displayHeight: number;
  close: () => void;
};
export function validateVideoRange(
  start: number,
  end: number,
  duration: number,
) {
  if (
    ![start, end, duration].every(Number.isFinite) ||
    start < 0 ||
    end <= start ||
    end > duration
  )
    throw new Error('Invalid video range');
  return { start, end };
}
export async function consumeVideoSamples<S extends VideoSampleLike>(
  samples: AsyncIterable<S>,
  options: {
    origin: number;
    start: number;
    end: number;
    resume?: VideoCheckpoint;
    signal: AbortSignal;
    process: (sample: S, time: number) => Promise<void>;
    onProgress: (checkpoint: VideoCheckpoint) => void;
  },
) {
  const { origin, start, end, resume, signal, process, onProgress } = options;
  let last = -Infinity,
    occurrence = 0,
    processed = resume?.processed ?? 0;
  for await (const sample of samples) {
    try {
      signal.throwIfAborted();
      const time = sample.timestamp - origin;
      if (!Number.isFinite(time) || time < last)
        throw new Error('Video samples not in presentation order');
      occurrence = time === last ? occurrence + 1 : 1;
      last = time;
      if (
        time < start ||
        time >= end ||
        (resume &&
          (time < resume.timestamp ||
            (time === resume.timestamp && occurrence <= resume.occurrence)))
      )
        continue;
      await process(sample, time);
      processed++;
      onProgress({ timestamp: time, occurrence, processed });
      signal.throwIfAborted();
    } finally {
      sample.close();
    }
  }
  signal.throwIfAborted();
  return processed;
}
