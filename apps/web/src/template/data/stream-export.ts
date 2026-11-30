import { csvCell } from './model.ts';
export type ExportColumn<T> = {
  id: string;
  label: string;
  read: (row: T, index: number) => unknown;
};
/** Writes one record at a time, awaiting sink backpressure. Commit only after successful traversal. */
export async function writeTabularStream<T>(
  rows: AsyncIterable<T>,
  columns: readonly ExportColumn<T>[],
  kind: 'csv' | 'json',
  sink: WritableStream<Uint8Array>,
  signal: AbortSignal,
): Promise<number> {
  const writer = sink.getWriter(),
    encoder = new TextEncoder();
  let count = 0;
  const write = async (text: string) => {
    signal.throwIfAborted();
    await writer.write(encoder.encode(text));
    signal.throwIfAborted();
  };
  const onAbort = () => {
    void writer.abort(signal.reason).catch(() => {});
  };
  signal.addEventListener('abort', onAbort, { once: true });
  try {
    await write(
      kind === 'csv'
        ? '\uFEFF' + columns.map((c) => csvCell(c.label)).join(',')
        : '[',
    );
    for await (const row of rows) {
      const values = columns.map((c) => c.read(row, count));
      await write(
        kind === 'csv'
          ? '\r\n' + values.map(csvCell).join(',')
          : (count ? ',\n' : '\n') +
              JSON.stringify(
                Object.fromEntries(columns.map((c, i) => [c.id, values[i]])),
              ),
      );
      count++;
    }
    if (kind === 'json') await write(count ? '\n]' : ']');
    signal.throwIfAborted();
    await writer.close();
    return count;
  } catch (error) {
    try {
      await writer.abort(error);
    } catch {
      /* Preserve the original failure. */
    }
    throw error;
  } finally {
    signal.removeEventListener('abort', onAbort);
    writer.releaseLock();
  }
}
type SavePicker = (options: {
  suggestedName: string;
  types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<{ createWritable: () => Promise<WritableStream<Uint8Array>> }>;
export function canStreamToFile() {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showSaveFilePicker?: SavePicker })
      .showSaveFilePicker === 'function'
  );
}
/** Invoke directly from a user action, before any network await. */
export async function openExportSink(kind: 'csv' | 'json') {
  const picker = (window as unknown as { showSaveFilePicker?: SavePicker })
    .showSaveFilePicker;
  if (!picker)
    throw new Error('Streaming file export is not available in this browser');
  const mime = kind === 'csv' ? 'text/csv' : 'application/json';
  const handle = await picker.call(window, {
    suggestedName: `data.${kind}`,
    types: [
      { description: kind.toUpperCase(), accept: { [mime]: [`.${kind}`] } },
    ],
  });
  return handle.createWritable();
}
