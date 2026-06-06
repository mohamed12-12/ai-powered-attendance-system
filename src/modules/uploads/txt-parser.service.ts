import { normalizeHeader, parseDelimitedText, rowsToObjects } from './upload-parser.utils';
import type { ParsedUploadFile } from './uploads.types';

const delimiters = ['\t', '|', ',', ';'];

export class TxtParserService {
  parse(content: string): ParsedUploadFile {
    const normalized = content.replace(/^\uFEFF/, '');

    let bestRows: string[][] = [];

    for (const delimiter of delimiters) {
      const rows = parseDelimitedText(normalized, delimiter);
      if (rows.length > bestRows.length) {
        bestRows = rows;
      }
    }

    const headers = bestRows.length > 0 ? bestRows[0].map(normalizeHeader) : [];

    return {
      fileType: 'txt',
      headers,
      rows: rowsToObjects(bestRows).map((values, index) => ({
        rowNumber: index + 2,
        values,
      })),
    };
  }
}
