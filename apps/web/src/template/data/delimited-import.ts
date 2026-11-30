/** Stateful RFC-style delimited parser: escaped quotes, CRLF and UTF decoding may span chunks. */
export type Delimiter = ',' | ';' | '\t' | '|';
export class DelimitedParser {
  private field = '';
  private row: string[] = [];
  private state: 'plain' | 'quoted' | 'closed' = 'plain';
  private skipLF = false;
  private first = true;
  private pending = false;
  private ended = false;
  private offset = 0;
  private delimiter: Delimiter;
  constructor(delimiter: Delimiter = ',') {
    this.delimiter = delimiter;
  }
  push(chunk: string): string[][] {
    if (this.ended) throw new Error('Parser already finished');
    const rows: string[][] = [];
    const field = () => {
      this.row.push(this.field);
      this.field = '';
      this.state = 'plain';
    };
    const row = () => {
      field();
      rows.push(this.row);
      this.row = [];
      this.pending = false;
    };
    for (const ch of chunk) {
      this.offset++;
      if (this.first) {
        this.first = false;
        if (ch === '\uFEFF') continue;
      }
      if (this.skipLF) {
        this.skipLF = false;
        if (ch === '\n') continue;
      }
      if (this.state === 'quoted') {
        if (ch === '"') this.state = 'closed';
        else this.field += ch;
        continue;
      }
      if (this.state === 'closed' && ch === '"') {
        this.field += '"';
        this.state = 'quoted';
        continue;
      }
      if (ch === this.delimiter) {
        field();
        this.pending = true;
        continue;
      }
      if (ch === '\r' || ch === '\n') {
        row();
        this.skipLF = ch === '\r';
        continue;
      }
      if (this.state === 'closed')
        throw new Error(
          `Unexpected character after closing quote at ${this.offset}`,
        );
      if (ch === '"') {
        if (this.field) throw new Error(`Unexpected quote at ${this.offset}`);
        this.state = 'quoted';
        this.pending = true;
        continue;
      }
      this.field += ch;
      this.pending = true;
    }
    return rows;
  }
  finish(): string[][] {
    if (this.ended) throw new Error('Parser already finished');
    this.ended = true;
    if (this.state === 'quoted') throw new Error('Unclosed CSV quote');
    return this.pending ||
      this.row.length ||
      this.field ||
      this.state === 'closed'
      ? [[...this.row, this.field]]
      : [];
  }
}
export async function* readTextChunks(
  blob: Blob,
  encoding: string,
  signal?: AbortSignal,
  onProgress?: (bytes: number, total: number) => void,
): AsyncGenerator<string> {
  const decoder = new TextDecoder(encoding, { fatal: true });
  const reader = blob.stream().getReader();
  let bytes = 0;
  const abort = () => {
    void reader.cancel(signal?.reason).catch(() => {});
  };
  signal?.addEventListener('abort', abort, { once: true });
  try {
    while (true) {
      signal?.throwIfAborted();
      const result = await reader.read();
      signal?.throwIfAborted();
      if (result.done) break;
      bytes += result.value.byteLength;
      const text = decoder.decode(result.value, { stream: true });
      onProgress?.(bytes, blob.size);
      if (text) yield text;
    }
    const tail = decoder.decode();
    if (tail) yield tail;
  } finally {
    signal?.removeEventListener('abort', abort);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
export async function* readDelimited(
  blob: Blob,
  delimiter: Delimiter,
  encoding = 'utf-8',
  signal?: AbortSignal,
  onProgress?: (bytes: number, total: number) => void,
) {
  const parser = new DelimitedParser(delimiter);
  for await (const chunk of readTextChunks(
    blob,
    encoding,
    signal,
    onProgress,
  )) {
    yield* parser.push(chunk);
  }
  yield* parser.finish();
}
export async function* readJSONLines(
  blob: Blob,
  encoding = 'utf-8',
  signal?: AbortSignal,
  onProgress?: (bytes: number, total: number) => void,
) {
  let pending = '',
    line = 0;
  function parse(text: string): Record<string, unknown> | undefined {
    line++;
    if (!text.trim()) return;
    try {
      const value: unknown = JSON.parse(text);
      if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error('Expected record');
      return value as Record<string, unknown>;
    } catch (e) {
      throw new Error(`JSONL line ${line}: ${String(e)}`);
    }
  }
  for await (const chunk of readTextChunks(
    blob,
    encoding,
    signal,
    onProgress,
  )) {
    pending += chunk;
    const lines = pending.split('\n');
    pending = lines.pop() ?? '';
    for (const text of lines) {
      const value = parse(text);
      if (value) yield value;
    }
  }
  if (pending) {
    const value = parse(pending);
    if (value) yield value;
  }
}
