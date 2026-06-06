import { describe, expect, it } from 'vitest';
import { FileValidationService } from '../../../src/modules/uploads/file-validation.service';

describe('FileValidationService', () => {
  const service = new FileValidationService();

  it('accepts supported file names', () => {
    expect(service.validateFileName('attendance.csv')).toBe('csv');
    expect(service.validateFileName('attendance.TXT')).toBe('txt');
    expect(service.validateFileName('attendance.dat')).toBe('dat');
    expect(service.validateFileName('attendance.xlsx')).toBe('xlsx');
  });

  it('rejects unsupported file names', () => {
    expect(() => service.validateFileName('attendance.pdf')).toThrow('Unsupported file type');
  });

  it('flags missing required headers', () => {
    const issues = service.validateParsedFile({
      fileType: 'csv',
      headers: ['fingerprint_id'],
      rows: [{ rowNumber: 2, values: { fingerprint_id: 'FP001' } }],
    });

    expect(issues.some((issue) => issue.message.includes('timestamp'))).toBe(true);
  });

  it('flags empty files as invalid row format', () => {
    const issues = service.validateParsedFile({
      fileType: 'csv',
      headers: ['fingerprint_id', 'timestamp', 'punch_type'],
      rows: [],
    });

    expect(issues.some((issue) => issue.message.includes('does not contain any attendance rows'))).toBe(true);
  });

  it('flags unsupported headers', () => {
    const issues = service.validateParsedFile({
      fileType: 'csv',
      headers: ['fingerprint_id', 'timestamp', 'punch_type', 'unexpected'],
      rows: [{ rowNumber: 2, values: { fingerprint_id: 'FP001', timestamp: 'x', punch_type: '0', unexpected: 'x' } }],
    });

    expect(issues.some((issue) => issue.message.includes('Unsupported column'))).toBe(true);
  });
});
