export type XlsxExporter = (
  headers: string[],
  rows: unknown[][],
) => Promise<ArrayBuffer>;

/** Full-template capability. The lean product resolves a different module before bundling. */
export const xlsxExporter: XlsxExporter | null = async (headers, rows) => {
  const { Workbook } = await import('exceljs');
  const workbook = new Workbook(),
    sheet = workbook.addWorksheet('Data');
  sheet.addRow(headers);
  for (const row of rows)
    sheet.addRow(
      row.map((value) =>
        value == null
          ? ''
          : typeof value === 'number' ||
              typeof value === 'boolean' ||
              typeof value === 'string'
            ? value
            : JSON.stringify(value),
      ),
    );
  sheet.getRow(1).font = { bold: true };
  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer).buffer as ArrayBuffer;
};
