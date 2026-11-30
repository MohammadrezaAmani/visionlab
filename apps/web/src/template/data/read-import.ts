import { flattenRecord, recordsAtPointer } from './transfer-config';
import { tabularText, recordsTable } from './import-model';
import {
  readDelimited,
  readJSONLines,
  type Delimiter,
} from './delimited-import';
export type ImportReadOptions = {
  delimiter?: Delimiter;
  encoding?: string;
  sheet?: string;
  jsonPointer?: string;
  flatten?: boolean;
  xmlPath?: string;
  signal?: AbortSignal;
  onProgress?: (bytes: number, total: number) => void;
};
export async function listImportSheets(file: File): Promise<string[]> {
  const { Workbook } = await import('exceljs');
  const book = new Workbook();
  await book.xlsx.load(await file.arrayBuffer());
  return book.worksheets.map((sheet) => sheet.name);
}
export async function readImport(
  file: File,
  options: ImportReadOptions = {},
): Promise<string[][]> {
  const { signal, onProgress, encoding = 'utf-8' } = options;
  signal?.throwIfAborted();
  const name = file.name.toLowerCase();
  if (name.endsWith('.json')) {
    const text = new TextDecoder(encoding, { fatal: true }).decode(
      await file.arrayBuffer(),
    );
    signal?.throwIfAborted();
    onProgress?.(file.size, file.size);
    return recordsTable(
      recordsAtPointer(JSON.parse(text), options.jsonPointer ?? '').map(
        (row) => (options.flatten ? flattenRecord(row) : row),
      ),
    );
  }
  if (name.endsWith('.jsonl') || name.endsWith('.ndjson')) {
    const records: Record<string, unknown>[] = [];
    for await (const row of readJSONLines(file, encoding, signal, onProgress))
      records.push(options.flatten ? flattenRecord(row) : row);
    return recordsTable(records);
  }
  if (name.endsWith('.csv') || name.endsWith('.tsv') || name.endsWith('.txt')) {
    const rows: string[][] = [];
    for await (const row of readDelimited(
      file,
      options.delimiter ?? (name.endsWith('.tsv') ? '\t' : ','),
      encoding,
      signal,
      onProgress,
    ))
      rows.push(row);
    return rows;
  }
  if (name.endsWith('.xml')) {
    const text = new TextDecoder(encoding, { fatal: true }).decode(
      await file.arrayBuffer(),
    );
    signal?.throwIfAborted();
    const { parseXMLRecords } = await import('./xml-import');
    const rows = parseXMLRecords(text, options.xmlPath ?? '');
    signal?.throwIfAborted();
    onProgress?.(file.size, file.size);
    return recordsTable(rows);
  }
  if (!name.endsWith('.xlsx'))
    throw new Error('Supported formats: CSV, TSV, JSON, JSONL, XML, XLSX');
  const { Workbook } = await import('exceljs');
  const book = new Workbook();
  await book.xlsx.load(await file.arrayBuffer());
  signal?.throwIfAborted();
  const sheet = options.sheet
    ? book.getWorksheet(options.sheet)
    : book.worksheets[0];
  if (!sheet || !sheet.rowCount || !sheet.columnCount)
    throw new Error('Workbook sheet has no data');
  const rows: string[][] = [];
  for (let r = 1; r <= sheet.rowCount; r++) {
    signal?.throwIfAborted();
    const row: string[] = [];
    for (let c = 1; c <= sheet.columnCount; c++) {
      const value = sheet.getCell(r, c).value;
      if (value && typeof value === 'object' && !(value instanceof Date)) {
        if ('formula' in value || 'sharedFormula' in value)
          row.push(tabularText(value.result));
        else if ('richText' in value)
          row.push(value.richText.map((part) => part.text).join(''));
        else if ('text' in value) row.push(String(value.text));
        else row.push(tabularText(value));
      } else row.push(tabularText(value));
    }
    rows.push(row);
  }
  onProgress?.(file.size, file.size);
  return rows;
}
