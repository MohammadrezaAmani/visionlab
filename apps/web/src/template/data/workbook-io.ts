import type { CellValue } from 'exceljs';
import { evaluateWorkbook, cellAddress } from './sheet-formula';
import { decodeWorkbook, type LocalWorkbook } from './workbook-model';
import {
  emptyLayout,
  regionOf,
  rectangular,
  type CellFormat,
} from './worksheet-model';
function rawValue(value: CellValue): string {
  if (value == null) return '';
  if (value instanceof Date) return value.toISOString();
  if (
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    typeof value === 'number'
  )
    return String(value);
  if ('richText' in value)
    return value.richText.map((part) => part.text).join('');
  if ('hyperlink' in value) return value.text;
  if ('error' in value) return value.error;
  if ('formula' in value && value.formula) return `=${value.formula}`;
  throw new Error('Unsupported Excel cell value');
}
function numberFormat(code: string | undefined): CellFormat {
  if (!code) return {};
  const m = /^0(?:\.(0+))?(%)?$/.exec(code);
  if (!m) return {};
  return { number: m[2] ? 'percent' : 'number', decimals: m[1]?.length ?? 0 };
}
export async function importWorkbookExcel(file: File): Promise<LocalWorkbook> {
  const { Workbook } = await import('exceljs'),
    book = new Workbook();
  await book.xlsx.load(await file.arrayBuffer());
  const sheets = book.worksheets.map((ws) => {
    const cells: string[][] = [],
      layout = emptyLayout();
    let width = 1;
    ws.eachRow({ includeEmpty: true }, (row, r) => {
      const values: string[] = [];
      row.eachCell({ includeEmpty: true }, (cell, c) => {
        values[c - 1] =
          cell.isMerged && cell.master.address !== cell.address
            ? ''
            : cell.formula
              ? `=${cell.formula}`
              : rawValue(cell.value);
        const horizontal = cell.alignment?.horizontal,
          fmt: CellFormat = {
            ...numberFormat(cell.numFmt),
            ...(cell.font?.bold ? { bold: true } : {}),
            ...(cell.font?.italic ? { italic: true } : {}),
            ...(horizontal === 'left' ||
            horizontal === 'right' ||
            horizontal === 'center'
              ? { align: horizontal }
              : {}),
          };
        if (Object.keys(fmt).length) layout.formats[`${r - 1}:${c - 1}`] = fmt;
      });
      width = Math.max(width, values.length);
      cells[r - 1] = Array.from(
        { length: values.length },
        (_, i) => values[i] ?? '',
      );
      if (row.height && Number.isFinite(row.height))
        layout.rowSizes[r - 1] = Math.min(
          400,
          Math.max(28, Math.round((row.height * 4) / 3)),
        );
    });
    if (!cells.length) cells.push(['']);
    const merges = (ws.model.merges ?? []).map((range) => {
      const [from, to] = range.split(':');
      const a = cellAddress(from ?? ''),
        b = cellAddress(to ?? '');
      if (!a || !b) throw new Error('Invalid Excel merged range');
      return regionOf(a, b);
    });
    const normalized = rectangular(
      cells,
      Math.max(cells.length, ...merges.map((m) => m.r1 + 1)),
      Math.max(width, ...merges.map((m) => m.c1 + 1)),
    );
    width = normalized[0]!.length;
    layout.merges = merges;
    ws.columns?.forEach((column, i) => {
      if (i < width && column.width && Number.isFinite(column.width))
        layout.columnSizes[i] = Math.min(
          900,
          Math.max(72, Math.round(column.width * 7 + 5)),
        );
    });
    const view = ws.views?.find((v) => v.state === 'frozen');
    if (view?.state === 'frozen') {
      layout.freezeColumns = Math.min(
        width - 1,
        Math.max(0, Math.trunc(view.xSplit ?? 0)),
      );
      layout.freezeRows = Math.min(
        normalized.length - 1,
        Math.max(0, Math.trunc(view.ySplit ?? 0)),
      );
    }
    return {
      id: crypto.randomUUID(),
      name: ws.name,
      cells: normalized,
      layout,
    };
  });
  if (!sheets.length) throw new Error('Workbook has no worksheets');
  return decodeWorkbook({ active: sheets[0]!.id, sheets });
}
export async function exportWorkbookExcel(
  book: LocalWorkbook,
): Promise<ArrayBuffer> {
  const { Workbook } = await import('exceljs'),
    out = new Workbook(),
    all = evaluateWorkbook(book.sheets);
  out.calcProperties.fullCalcOnLoad = true;
  for (const sheet of book.sheets) {
    const ws = out.addWorksheet(sheet.name),
      results = all.get(sheet.id),
      layout = sheet.layout;
    sheet.cells.forEach((row, r) =>
      row.forEach((raw, c) => {
        const cell = ws.getCell(r + 1, c + 1),
          result = results?.[r]?.[c];
        if (raw.startsWith('='))
          cell.value = {
            formula: raw.slice(1),
            ...(typeof result === 'number' ? { result } : {}),
          };
        else if (
          /^[-+]?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[-+]?\d+)?$/i.test(raw) &&
          Number.isFinite(Number(raw))
        )
          cell.value = Number(raw);
        else cell.value = raw;
        const fmt = layout?.formats[`${r}:${c}`];
        if (fmt) {
          cell.font = { bold: fmt.bold ?? false, italic: fmt.italic ?? false };
          if (fmt.align) cell.alignment = { horizontal: fmt.align };
          if (fmt.number === 'number' || fmt.number === 'percent')
            cell.numFmt = `0${fmt.decimals === 0 ? '' : '.' + '0'.repeat(fmt.decimals ?? 2)}${fmt.number === 'percent' ? '%' : ''}`;
        }
      }),
    );
    if (layout) {
      for (const m of layout.merges ?? [])
        ws.mergeCells(m.r0 + 1, m.c0 + 1, m.r1 + 1, m.c1 + 1);
      for (const [ruleIndex, rule] of (layout.rules ?? []).entries()) {
        const address = (r: number, c: number) =>
            ws.getCell(r + 1, c + 1).address,
          anchor = address(rule.region.r0, rule.region.c0),
          ref = `${anchor}:${address(rule.region.r1, rule.region.c1)}`;
        const quoted = `"${rule.value.replace(/"/g, '""')}"`,
          expression =
            rule.operator === 'empty'
              ? `ISBLANK(${anchor})`
              : rule.operator === 'contains'
                ? `ISNUMBER(SEARCH(${quoted},${anchor}))`
                : rule.operator === 'equal'
                  ? `${anchor}=${quoted}`
                  : `AND(ISNUMBER(${anchor}),${anchor}${rule.operator === 'greater' ? '>' : '<'}${Number(rule.value)})`;
        ws.addConditionalFormatting({
          ref,
          rules: [
            {
              type: 'expression',
              formulae: [expression],
              priority: ruleIndex + 1,
              style: {
                fill: {
                  type: 'pattern',
                  pattern: 'solid',
                  fgColor: { argb: 'FF' + rule.color.slice(1).toUpperCase() },
                },
              },
            },
          ],
        });
      }
      for (const [i, px] of Object.entries(layout.rowSizes))
        ws.getRow(Number(i) + 1).height = (px * 3) / 4;
      for (const [i, px] of Object.entries(layout.columnSizes))
        ws.getColumn(Number(i) + 1).width = (px - 5) / 7;
      if (layout.freezeRows || layout.freezeColumns)
        ws.views = [
          {
            state: 'frozen',
            xSplit: layout.freezeColumns,
            ySplit: layout.freezeRows,
          },
        ];
    }
  }
  const bytes = await out.xlsx.writeBuffer();
  return new Uint8Array(bytes).buffer as ArrayBuffer;
}
