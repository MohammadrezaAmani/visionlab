import { countClasses, visibleDetections, type FrameResult } from './model.ts';
export type BatchItem =
  | {
      index: number;
      name: string;
      bytes: number;
      status: 'complete';
      width: number;
      height: number;
      count: number;
      groups: ReturnType<typeof countClasses>;
      model: FrameResult['model'];
      backend: FrameResult['backend'];
      inferenceMs: number;
      targetCategory?: string;
      threshold: number;
      category: string;
    }
  | {
      index: number;
      name: string;
      bytes: number;
      status: 'failed';
      error: string;
    };
export function summarizeImage(
  index: number,
  file: Pick<File, 'name' | 'size'>,
  result: FrameResult,
  threshold: number,
  category: string,
): BatchItem {
  const rows = visibleDetections(result.detections, threshold, category);
  return {
    index,
    name: file.name,
    bytes: file.size,
    status: 'complete',
    width: result.width,
    height: result.height,
    count: rows.length,
    groups: countClasses(rows),
    model: result.model,
    backend: result.backend,
    inferenceMs: result.inferenceMs,
    targetCategory: result.targetCategory,
    threshold,
    category,
  };
}
/** At most one decoded image/inference is active. Failures are individual results;
 * an abort never becomes a failed-file record or starts another file. */
export async function runImageBatch<T extends Pick<File, 'name' | 'size'>>(
  files: readonly T[],
  options: {
    signal: AbortSignal;
    process: (file: T, index: number) => Promise<BatchItem>;
    onResult: (item: BatchItem) => void;
  },
) {
  let processed = 0;
  for (const [offset, file] of files.entries()) {
    options.signal.throwIfAborted();
    let item: BatchItem;
    try {
      item = await options.process(file, offset + 1);
    } catch (e) {
      options.signal.throwIfAborted();
      item = {
        index: offset + 1,
        name: file.name,
        bytes: file.size,
        status: 'failed',
        error: e instanceof Error ? e.message : String(e),
      };
    }
    options.signal.throwIfAborted();
    options.onResult(item);
    processed++;
    options.signal.throwIfAborted();
  }
  return processed;
}
function quote(v: unknown) {
  const value = String(v ?? '');
  return (
    '"' +
    (/^[=+\-@\t\r]/.test(value) ? "'" + value : value).replaceAll('"', '""') +
    '"'
  );
}
export function batchCSV(rows: readonly BatchItem[]) {
  return [
    'index,file,bytes,status,model,backend,width,height,count,confidence,category,target_category,inference_ms,classes,error',
    ...rows.map((r) =>
      [
        r.index,
        r.name,
        r.bytes,
        r.status,
        ...(r.status === 'complete'
          ? [
              r.model,
              r.backend,
              r.width,
              r.height,
              r.count,
              r.threshold,
              r.category,
              r.targetCategory,
              r.inferenceMs,
              JSON.stringify(r.groups),
              '',
            ]
          : ['', '', '', '', '', '', '', '', '', '', r.error]),
      ]
        .map(quote)
        .join(','),
    ),
  ].join('\r\n');
}
