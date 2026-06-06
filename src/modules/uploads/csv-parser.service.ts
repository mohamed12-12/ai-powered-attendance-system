import { parseDelimitedText, rowsToObjects } from './upload-parser.utils';
import { normalizeHeader } from './upload-parser.utils';
import type { ParsedUploadFile } from './uploads.types';

export class CsvParserService {
  parse(content: string): ParsedUploadFile {
    const rows = parseDelimitedText(content, ',');
    const headers = rows.length > 0 ? rows[0].map(normalizeHeader) : [];

    return {
      fileType: 'csv',
      headers,
      rows: rowsToObjects(rows).map((values, index) => ({
        rowNumber: index + 2,
        values,
      })),
    };
  }
}
