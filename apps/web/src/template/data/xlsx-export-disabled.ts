import type { XlsxExporter } from './xlsx-export-profile';

/** No XLSX capability in the lean product; no runtime dependency on ExcelJS. */
export const xlsxExporter: XlsxExporter | null = null;
