import * as XLSX from 'xlsx';

export interface ExcelExportPayload {
  sheetName: string;
  fileName: string;
  rows: Array<Record<string, unknown>>;
}

const formatValue = (value: unknown): unknown => {
  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Array.isArray(value)) {
    return value.map((entry) => formatValue(entry));
  }

  if (value && typeof value === 'object') {
    return JSON.stringify(value);
  }

  return value;
};

export class ExcelExportService {
  exportRows(payload: ExcelExportPayload): Buffer {
    const workbook = XLSX.utils.book_new();
    const sheetRows = payload.rows.map((row) =>
      Object.fromEntries(Object.entries(row).map(([key, value]) => [key, formatValue(value)])),
    );
    const worksheet = XLSX.utils.json_to_sheet(sheetRows);

    XLSX.utils.book_append_sheet(workbook, worksheet, payload.sheetName);
    return XLSX.write(workbook, { bookType: 'xlsx', type: 'buffer' }) as Buffer;
  }
}
