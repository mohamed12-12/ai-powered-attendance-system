import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { CsvParserService } from '../../../src/modules/uploads/csv-parser.service';
import { DatParserService } from '../../../src/modules/uploads/dat-parser.service';
import { TxtParserService } from '../../../src/modules/uploads/txt-parser.service';
import { XlsxParserService } from '../../../src/modules/uploads/xlsx-parser.service';

describe('Upload parsers', () => {
  it('parses CSV content', () => {
    const parser = new CsvParserService();
    const parsed = parser.parse([
      'fingerprint_id,timestamp,device_id,punch_type,verify_type,reserved',
      'FP001,2026-06-07T09:00:00.000Z,DEV-1,0,1,',
    ].join('\n'));

    expect(parsed.headers).toEqual([
      'fingerprint_id',
      'timestamp',
      'device_id',
      'punch_type',
      'verify_type',
      'reserved',
    ]);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]?.values.fingerprint_id).toBe('FP001');
  });

  it('parses TXT content using tabs', () => {
    const parser = new TxtParserService();
    const parsed = parser.parse([
      'employee_id\ttimestamp\tdevice_id\tpunch_type\tverify_type\treserved',
      '22222222-2222-2222-2222-222222222222\t2026-06-07T09:00:00.000Z\tDEV-1\t1\t1\t',
    ].join('\n'));

    expect(parsed.headers[0]).toBe('employee_id');
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]?.values.employee_id).toBe('22222222-2222-2222-2222-222222222222');
  });

  it('parses DAT content without headers and trims whitespace', () => {
    const parser = new DatParserService();
    const parsed = parser.parse([
      ' 13\t2026-05-03 07:35:18\t1\t0\t1\t0 ',
      'FP001\t2026-05-03 08:00:00\tDEV-1\t1\t2\t  ',
    ].join('\n'));

    expect(parsed.fileType).toBe('dat');
    expect(parsed.headers).toEqual([
      'fingerprint_id',
      'timestamp',
      'device_id',
      'punch_type',
      'verify_type',
      'reserved',
    ]);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]?.values.fingerprint_id).toBe('13');
    expect(parsed.rows[0]?.values.device_id).toBe('1');
    expect(parsed.rows[0]?.values.verify_type).toBe('1');
    expect(parsed.rows[0]?.values.reserved).toBe('0');
  });

  it('parses XLSX content', () => {
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      ['fingerprint_id', 'timestamp', 'device_id', 'punch_type', 'verify_type', 'reserved'],
      ['FP001', '2026-06-07T09:00:00.000Z', 'DEV-1', 0, 1, ''],
    ]);
    XLSX.utils.book_append_sheet(workbook, sheet, 'Sheet1');

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    const parser = new XlsxParserService();
    const parsed = parser.parse(buffer);

    expect(parsed.fileType).toBe('xlsx');
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]?.values.punch_type).toBe('0');
  });
});
