import * as XLSX from 'xlsx';
import { normalizeCell, normalizeHeader } from './upload-parser.utils';
import type { ParsedUploadFile } from './uploads.types';

export class XlsxParserService {
  parse(content: Buffer): ParsedUploadFile {
    const workbook = XLSX.read(content, { type: 'buffer', cellDates: true });
    const firstSheetName = workbook.SheetNames[0];

    if (!firstSheetName) {
      return {
        fileType: 'xlsx',
        headers: [],
        rows: [],
      };
    }

    const sheet = workbook.Sheets[firstSheetName];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      raw: false,
    }) as unknown[][];

    if (matrix.length === 0) {
      return {
        fileType: 'xlsx',
        headers: [],
        rows: [],
      };
    }

    const headers = (matrix[0] as unknown[]).map((value) => normalizeHeader(String(value ?? '')));
    const rows = matrix.slice(1).map((row, index) => {
      const values: Record<string, string | null> = {};

      headers.forEach((header, headerIndex) => {
        values[header] = normalizeCell(row[headerIndex] ?? null);
      });

      return {
        rowNumber: index + 2,
        values,
      };
    }).filter((row) => Object.values(row.values).some((value) => value !== null));

    return {
      fileType: 'xlsx',
      headers,
      rows,
    };
  }
}
