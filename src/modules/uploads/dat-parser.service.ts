import { normalizeCell } from './upload-parser.utils';
import { ValidationError } from '../shared/errors';
import type { ParsedUploadFile } from './uploads.types';

const FIELD_NAMES = [
  'fingerprint_id',
  'timestamp',
  'device_id',
  'punch_type',
  'verify_type',
  'reserved',
] as const;

export class DatParserService {
  parse(content: string): ParsedUploadFile {
    const normalized = content.replace(/^\uFEFF/, '');
    const rows = normalized
      .split(/\r?\n/)
      .filter((line) => line.replace(/\r/g, '').trim().length > 0)
      .map((line, index) => {
        const sanitizedLine = line.replace(/\r/g, '');
        const cells = sanitizedLine.split('\t').map((cell) => cell.trim());
        if (cells.length !== FIELD_NAMES.length) {
          throw new ValidationError('DAT rows must contain exactly 6 tab-separated columns.');
        }
        const values: Record<string, string | null> = {};

        FIELD_NAMES.forEach((field, fieldIndex) => {
          values[field] = normalizeCell(cells[fieldIndex] ?? null);
        });

        return {
          rowNumber: index + 1,
          values,
        };
      })
      .filter((row) => Object.values(row.values).some((value) => value !== null));

    return {
      fileType: 'dat',
      headers: [...FIELD_NAMES],
      rows,
    };
  }
}
