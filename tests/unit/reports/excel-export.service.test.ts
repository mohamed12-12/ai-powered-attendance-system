import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { ExcelExportService } from '../../../src/modules/reports/excel-export.service';
import { dateKeyToUtcDate } from '../../../src/modules/attendance/attendance-date.utils';

describe('ExcelExportService', () => {
  it('exports report rows to an xlsx buffer', () => {
    const service = new ExcelExportService();
    const buffer = service.exportRows({
      sheetName: 'Daily Attendance',
      fileName: 'daily-attendance.xlsx',
      rows: [
        {
          employeeId: 'emp-1',
          employeeName: 'Mona',
          attendanceDate: dateKeyToUtcDate('2026-06-07'),
          status: 'COMPLETE',
          workedMinutes: 480,
        },
        {
          employeeId: 'emp-2',
          employeeName: 'Omar',
          attendanceDate: dateKeyToUtcDate('2026-06-10'),
          status: 'SHORTAGE',
          workedMinutes: 420,
        },
      ],
    });

    expect(Buffer.isBuffer(buffer)).toBe(true);

    const workbook = XLSX.read(buffer, { type: 'buffer' });
    expect(workbook.SheetNames).toEqual(['Daily Attendance']);

    const sheet = workbook.Sheets['Daily Attendance'];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null });

    expect(rows).toEqual([
      {
        employeeId: 'emp-1',
        employeeName: 'Mona',
        attendanceDate: '2026-06-07T00:00:00.000Z',
        status: 'COMPLETE',
        workedMinutes: 480,
      },
      {
        employeeId: 'emp-2',
        employeeName: 'Omar',
        attendanceDate: '2026-06-10T00:00:00.000Z',
        status: 'SHORTAGE',
        workedMinutes: 420,
      },
    ]);
  });
});
