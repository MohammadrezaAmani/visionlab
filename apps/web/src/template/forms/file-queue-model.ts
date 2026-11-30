import { StreamingSHA256 } from './sha256-stream.ts';
export type FileIdentity = {
  name: string;
  size: number;
  lastModified: number;
  webkitRelativePath?: string;
};
export function fileIdentity(file: FileIdentity) {
  return JSON.stringify([
    file.webkitRelativePath || file.name,
    file.size,
    file.lastModified,
  ]);
}
export function uniqueFiles<T extends FileIdentity>(
  existing: readonly T[],
  incoming: readonly T[],
) {
  const seen = new Set(existing.map(fileIdentity)),
    accepted: T[] = [],
    duplicates: T[] = [];
  for (const file of incoming) {
    const key = fileIdentity(file);
    if (seen.has(key)) duplicates.push(file);
    else {
      seen.add(key);
      accepted.push(file);
    }
  }
  return { accepted, duplicates };
}
export type ProcessingContext = { checkpoint: () => Promise<void> };
/** Incremental digest. Retains only the current stream chunk and fixed hash state.
 * Yield periodically so cancellation and pause remain responsive on the main thread. */
export async function sha256File(
  file: Blob,
  signal: AbortSignal,
  progress: (fraction: number | null) => void,
  context?: ProcessingContext,
) {
  signal.throwIfAborted();
  const reader = file.stream().getReader(),
    hash = new StreamingSHA256();
  let length = 0,
    lastYield = performance.now();
  const cancel = () => {
    void reader.cancel(signal.reason).catch(() => {});
  };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    while (true) {
      signal.throwIfAborted();
      await context?.checkpoint();
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      hash.update(value);
      length += value.byteLength;
      progress(file.size ? length / file.size : 1);
      if (performance.now() - lastYield >= 12) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        lastYield = performance.now();
      }
    }
    signal.throwIfAborted();
    progress(1);
    return hash.digest();
  } finally {
    signal.removeEventListener('abort', cancel);
    try {
      await reader.cancel();
    } catch {}
    reader.releaseLock();
  }
}
export type DetectedFileType = { mime: string; signature: string };
export async function detectFileType(
  file: Blob,
): Promise<DetectedFileType | undefined> {
  const b = new Uint8Array(await file.slice(0, 32).arrayBuffer());
  const starts = (bytes: number[], at = 0) =>
    bytes.every((n, i) => b[at + i] === n);
  const str = (text: string, at = 0) =>
    starts(
      [...text].map((c) => c.charCodeAt(0)),
      at,
    );
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return { mime: 'image/png', signature: 'PNG' };
  if (starts([0xff, 0xd8, 0xff]))
    return { mime: 'image/jpeg', signature: 'JPEG' };
  if (str('GIF87a') || str('GIF89a'))
    return { mime: 'image/gif', signature: 'GIF' };
  if (str('RIFF') && str('WEBP', 8))
    return { mime: 'image/webp', signature: 'WEBP' };
  if (str('RIFF') && str('WAVE', 8))
    return { mime: 'audio/wav', signature: 'WAVE' };
  if (str('%PDF-')) return { mime: 'application/pdf', signature: 'PDF' };
  if (
    starts([0x50, 0x4b, 0x03, 0x04]) ||
    starts([0x50, 0x4b, 0x05, 0x06]) ||
    starts([0x50, 0x4b, 0x07, 0x08])
  )
    return { mime: 'application/zip', signature: 'ZIP container' };
  if (starts([0x1f, 0x8b]))
    return { mime: 'application/gzip', signature: 'GZIP' };
  if (str('ftyp', 4))
    return { mime: 'application/mp4', signature: 'ISO BMFF container' };
  if (starts([0x1a, 0x45, 0xdf, 0xa3]))
    return { mime: 'application/webm', signature: 'EBML container' };
  if (str('OggS'))
    return { mime: 'application/ogg', signature: 'OGG container' };
  if (str('ID3')) return { mime: 'audio/mpeg', signature: 'ID3' };
  return undefined; // Unknown signature is not evidence of corruption or safety.
}
