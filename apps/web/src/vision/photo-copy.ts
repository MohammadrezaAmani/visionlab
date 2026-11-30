import { copyPhotos, type CopyItem } from './photo-library';
export function directoryExportAvailable() {
  return (
    typeof window !== 'undefined' &&
    typeof (window as Window & { showDirectoryPicker?: unknown })
      .showDirectoryPicker === 'function'
  );
}
export async function pickPhotoDestination() {
  const picker = (
    window as Window & {
      showDirectoryPicker?: (options: {
        mode: 'readwrite';
      }) => Promise<FileSystemDirectoryHandle>;
    }
  ).showDirectoryPicker;
  if (!picker) throw Error('Directory export unavailable');
  return picker.call(window, { mode: 'readwrite' });
}
/** New directory for every export; never modifies original files or reuses an export. */
export async function exportPhotoDirectory(
  parent: FileSystemDirectoryHandle,
  items: readonly CopyItem[],
  signal: AbortSignal,
  onProgress: (n: number) => void,
) {
  signal.throwIfAborted();
  const folder = `VisionLab-${crypto.randomUUID()}`,
    root = await parent.getDirectoryHandle(folder, { create: true });
  const write = async (path: string, blob: Blob, signal: AbortSignal) => {
    const parts = path.split('/'),
      filename = parts.pop()!;
    let dir = root;
    for (const part of parts) {
      signal.throwIfAborted();
      dir = await dir.getDirectoryHandle(part, { create: true });
    }
    signal.throwIfAborted();
    const handle = await dir.getFileHandle(filename, { create: true });
    const writable = await handle.createWritable();
    try {
      await blob.stream().pipeTo(writable, { signal });
    } catch (e) {
      try {
        await dir.removeEntry(filename);
      } catch {
        /* report original write failure */
      }
      throw e;
    }
  };
  return { ...(await copyPhotos(items, write, signal, onProgress)), folder };
}

/** Portable ZIP for browsers without a destination picker. Uncompressed image
 * bytes avoid redundant CPU work. The completed archive is held as a Blob. */
export async function exportPhotoZip(
  items: readonly CopyItem[],
  signal: AbortSignal,
  onProgress: (n: number) => void,
) {
  const { Zip, ZipPassThrough } = await import('fflate');
  const parts: BlobPart[] = [];
  let failure: unknown,
    finished = false;
  const zip = new Zip((err, data, final) => {
    if (err) {
      failure = err;
      return;
    }
    if (data) parts.push(new Uint8Array(data));
    if (final) finished = true;
  });
  // fflate writes classic ZIP, not ZIP64. These are file format limits, not user quotas.
  if (
    items.reduce(
      (count, i) => count + 1 + (i.sidecar !== undefined ? 1 : 0),
      1,
    ) > 65535 ||
    items.reduce(
      (size, i) =>
        size +
        i.file.size +
        (i.sidecar === undefined ? 0 : new Blob([i.sidecar]).size) +
        2048,
      0,
    ) >= 0xffffffff
  )
    throw Error(
      'Archive exceeds classic ZIP limits. Use directory export or a smaller selection.',
    );
  try {
    const result = await copyPhotos(
      items,
      async (path, blob, signal) => {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        signal.throwIfAborted();
        if (failure) throw failure;
        try {
          const entry = new ZipPassThrough(path);
          zip.add(entry);
          entry.push(bytes, true);
          if (failure) throw failure;
        } catch (e) {
          failure = e;
          throw e;
        }
      },
      signal,
      onProgress,
    );
    if (failure) throw failure;
    zip.end();
    if (failure) throw failure;
    if (!finished) throw Error('ZIP did not complete');
    return { ...result, blob: new Blob(parts, { type: 'application/zip' }) };
  } catch (e) {
    zip.terminate();
    throw e;
  }
}
