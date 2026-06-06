import { describe, expect, it, vi } from 'vitest';
import { AiExplanationService } from '../../../src/modules/ai/ai-explanation.service';
import { AiReportExplanationService } from '../../../src/modules/ai/ai-report-explanation.service';
import type { AiTextProvider } from '../../../src/modules/ai/ai-provider';
import type { AttendanceReportService } from '../../../src/modules/reports/attendance-report.service';
import { dateKeyToUtcDate } from '../../../src/modules/attendance/attendance-date.utils';
import { AI_DISCLAIMER } from '../../../src/modules/ai/ai-explanation.types';
import type { AttendanceReportRow } from '../../../src/modules/reports/reports.types';

const buildDailyRow = (overrides: Partial<AttendanceReportRow> = {}): AttendanceReportRow => ({
  employeeId: 'emp-1',
  employeeName: 'Mona',
  departmentId: 'dep-1',
  departmentName: 'Sales',
  attendanceDate: dateKeyToUtcDate('2026-06-07'),
  attendanceDateKey: '2026-06-07',
  checkIn: new Date('2026-06-07T06:00:00.000Z'),
  checkOut: new Date('2026-06-07T14:00:00.000Z'),
  workedMinutes: 480,
  requiredMinutes: 480,
  shortageMinutes: 0,
  overtimeMinutes: 0,
  status: 'COMPLETE' as const,
  batchId: 'batch-1',
  processingRunId: 'run-1',
  ...overrides,
});

describe('AiExplanationService', () => {
  it('returns a local missing-data response without calling the provider', async () => {
    const provider: AiTextProvider = {
      generateText: vi.fn(),
    };

    const service = new AiExplanationService(provider);
    const result = await service.summarizeReport({
      report: 'daily',
      filters: {},
      rows: [],
      summaryMetrics: {},
    });

    expect(result.explanation).toContain(AI_DISCLAIMER);
    expect(result.explanation).toContain('Data is missing');
    expect(provider.generateText).not.toHaveBeenCalled();
  });

  it('prepends the disclaimer and sends a guarded prompt to the provider', async () => {
    const provider: AiTextProvider = {
      generateText: vi.fn().mockResolvedValue('- One grounded explanation.'),
    };

    const service = new AiExplanationService(provider);
    const result = await service.summarizeReport({
      report: 'daily',
      filters: { dateFrom: '2026-06-01', dateTo: '2026-06-30' },
      rows: [buildDailyRow()],
      summaryMetrics: { totalWorkedMinutes: 480 },
    });

    const prompt = vi.mocked(provider.generateText).mock.calls[0][0];
    expect(prompt).toContain('Do not calculate attendance');
    expect(prompt).toContain('"attendanceDateKey": "2026-06-07"');
    expect(result.explanation).toContain(AI_DISCLAIMER);
    expect(result.explanation).toContain('- One grounded explanation.');
  });
});

describe('AiReportExplanationService', () => {
  it('builds summary metrics from daily report rows', async () => {
    const reports = {
      getDailyAttendanceReport: vi.fn().mockResolvedValue([
        buildDailyRow(),
        buildDailyRow({
          employeeId: 'emp-2',
          employeeName: 'Omar',
          attendanceDate: dateKeyToUtcDate('2026-06-08'),
          attendanceDateKey: '2026-06-08',
          workedMinutes: 540,
          overtimeMinutes: 60,
          status: 'OVERTIME',
        }),
      ]),
      getMonthlyAttendanceReport: vi.fn(),
      getEmployeeAttendanceReport: vi.fn(),
      getExceptionsReport: vi.fn(),
      getOvertimeReport: vi.fn(),
      getShortageReport: vi.fn(),
    } as unknown as AttendanceReportService;

    const ai = {
      summarizeReport: vi.fn().mockResolvedValue({
        kind: 'report-summary',
        report: 'daily',
        disclaimer: AI_DISCLAIMER,
        explanation: `${AI_DISCLAIMER}\n\n- Summary`,
        rowCount: 2,
        summaryMetrics: {},
      }),
      explainExceptions: vi.fn(),
      explainAnomalies: vi.fn(),
    } as unknown as AiExplanationService;

    const service = new AiReportExplanationService(reports, ai);
    await service.summarizeReport({ report: 'daily', filters: { dateFrom: '2026-06-01' } });

    expect(vi.mocked(ai.summarizeReport)).toHaveBeenCalledWith(
      expect.objectContaining({
        summaryMetrics: expect.objectContaining({
          uniqueEmployees: 2,
          totalWorkedMinutes: 1020,
          totalOvertimeMinutes: 60,
          firstDate: '2026-06-07',
          lastDate: '2026-06-08',
        }),
      }),
    );
  });
});
