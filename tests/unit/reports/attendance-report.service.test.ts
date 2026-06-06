import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ValidationError } from '../../../src/modules/shared/errors';
import { AttendanceReportService } from '../../../src/modules/reports/attendance-report.service';
import { dateKeyToUtcDate } from '../../../src/modules/attendance/attendance-date.utils';
import { createPrismaMock } from '../test-helpers';

const row = (args: {
  employeeId: string;
  date: string;
  status: 'MISSING_CHECK_IN' | 'MISSING_CHECK_OUT' | 'SHORTAGE' | 'COMPLETE' | 'OVERTIME' | 'WEEKEND' | 'HOLIDAY';
  workedMinutes: number;
  requiredMinutes?: number;
  shortageMinutes?: number;
  overtimeMinutes?: number;
}) => ({
  employeeId: args.employeeId,
  batchId: 'batch-1',
  processingRunId: 'run-1',
  attendanceDate: dateKeyToUtcDate(args.date),
  checkIn: new Date(`${args.date}T09:00:00.000Z`),
  checkOut: new Date(`${args.date}T17:00:00.000Z`),
  workedMinutes: args.workedMinutes,
  requiredMinutes: args.requiredMinutes ?? 480,
  shortageMinutes: args.shortageMinutes ?? Math.max((args.requiredMinutes ?? 480) - args.workedMinutes, 0),
  overtimeMinutes: args.overtimeMinutes ?? Math.max(args.workedMinutes - (args.requiredMinutes ?? 480), 0),
  status: args.status,
});

describe('AttendanceReportService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: AttendanceReportService;

  const employees = [
    { id: 'emp-1', name: 'Mona', departmentId: 'dep-1' },
    { id: 'emp-2', name: 'Omar', departmentId: 'dep-2' },
  ];

  const departments = [
    { id: 'dep-1', name: 'Sales' },
    { id: 'dep-2', name: 'HR' },
  ];

  const dataset = [
    row({ employeeId: 'emp-1', date: '2026-06-07', status: 'COMPLETE', workedMinutes: 480 }),
    row({ employeeId: 'emp-1', date: '2026-06-08', status: 'OVERTIME', workedMinutes: 540 }),
    row({ employeeId: 'emp-1', date: '2026-06-09', status: 'SHORTAGE', workedMinutes: 420 }),
    row({ employeeId: 'emp-1', date: '2026-07-01', status: 'HOLIDAY', workedMinutes: 600 }),
    row({ employeeId: 'emp-2', date: '2026-06-10', status: 'MISSING_CHECK_OUT', workedMinutes: 0 }),
    row({ employeeId: 'emp-2', date: '2026-07-04', status: 'WEEKEND', workedMinutes: 360 }),
  ];

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new AttendanceReportService(prisma);

    vi.mocked(prisma.dailyAttendance.findMany).mockImplementation(async (args?: Record<string, unknown>) => {
      const where = (args?.where ?? {}) as Record<string, unknown>;
      const attendanceDate = where.attendanceDate as { gte?: Date; lte?: Date } | undefined;
      const employeeId = where.employeeId as { in?: string[] } | undefined;
      const status = where.status as string | undefined;

      return dataset.filter((record) => {
        if (attendanceDate?.gte && record.attendanceDate.getTime() < attendanceDate.gte.getTime()) {
          return false;
        }

        if (attendanceDate?.lte && record.attendanceDate.getTime() > attendanceDate.lte.getTime()) {
          return false;
        }

        if (employeeId?.in && !employeeId.in.includes(record.employeeId)) {
          return false;
        }

        if (status && record.status !== status) {
          return false;
        }

        return true;
      });
    });

    vi.mocked(prisma.employee.findMany).mockImplementation(async (args?: Record<string, unknown>) => {
      const where = (args?.where ?? {}) as Record<string, unknown>;
      const ids = where.id as { in?: string[] } | undefined;
      const departmentId = where.departmentId as string | undefined;

      if (departmentId) {
        return employees.filter((employee) => employee.departmentId === departmentId);
      }

      if (ids?.in) {
        return employees.filter((employee) => ids.in?.includes(employee.id));
      }

      return employees;
    });

    vi.mocked(prisma.employee.findUnique).mockImplementation(async (args?: Record<string, unknown>) => {
      const where = (args?.where ?? {}) as Record<string, unknown>;
      const id = where.id as string | undefined;
      if (!id) {
        return null;
      }

      return employees.find((employee) => employee.id === id) ?? null;
    });

    vi.mocked(prisma.department.findMany).mockImplementation(async (args?: Record<string, unknown>) => {
      const where = (args?.where ?? {}) as Record<string, unknown>;
      const ids = where.id as { in?: string[] } | undefined;

      if (!ids?.in) {
        return departments;
      }

      return departments.filter((department) => ids.in?.includes(department.id));
    });
  });

  it('returns a daily attendance report with department enrichment', async () => {
    const result = await service.getDailyAttendanceReport({
      dateFrom: '2026-06-01',
      dateTo: '2026-06-30',
      departmentId: 'dep-1',
      status: 'COMPLETE',
    });

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      employeeId: 'emp-1',
      employeeName: 'Mona',
      departmentId: 'dep-1',
      departmentName: 'Sales',
      status: 'COMPLETE',
      workedMinutes: 480,
    });
    expect(prisma.rawPunch.findMany).not.toHaveBeenCalled();
    expect(prisma.dailyAttendance.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          attendanceDate: expect.objectContaining({
            gte: expect.any(Date),
            lte: expect.any(Date),
          }),
          employeeId: { in: ['emp-1'] },
          status: 'COMPLETE',
        }),
      }),
    );
  });

  it('groups a monthly report by employee and month', async () => {
    const result = await service.getMonthlyAttendanceReport({
      dateFrom: '2026-06-01',
      dateTo: '2026-07-31',
    });

    expect(result).toHaveLength(4);

    const juneMona = result.find((entry) => entry.employeeId === 'emp-1' && entry.monthKey === '2026-06');
    expect(juneMona).toMatchObject({
      completeDays: 1,
      overtimeDays: 1,
      shortageDays: 1,
      totalDays: 3,
      totalWorkedMinutes: 1440,
      totalRequiredMinutes: 1440,
    });
  });

  it('returns employee-specific daily attendance rows', async () => {
    const result = await service.getEmployeeAttendanceReport({
      employeeId: 'emp-2',
      dateFrom: '2026-06-01',
      dateTo: '2026-07-31',
    });

    expect(result.map((entry) => entry.employeeId)).toEqual(['emp-2', 'emp-2']);
  });

  it('returns only exception rows for the exceptions report', async () => {
    const result = await service.getExceptionsReport({
      dateFrom: '2026-06-01',
      dateTo: '2026-07-31',
    });

    expect(result.map((entry) => entry.status)).toEqual(['SHORTAGE', 'MISSING_CHECK_OUT']);
  });

  it('returns only overtime rows for overtime and shortage reports', async () => {
    const overtime = await service.getOvertimeReport({
      dateFrom: '2026-06-01',
      dateTo: '2026-07-31',
    });
    const shortage = await service.getShortageReport({
      dateFrom: '2026-06-01',
      dateTo: '2026-07-31',
    });

    expect(overtime.map((entry) => entry.status)).toEqual(['OVERTIME']);
    expect(shortage.map((entry) => entry.status)).toEqual(['SHORTAGE']);
  });

  it('rejects an invalid date range', async () => {
    await expect(
      service.getDailyAttendanceReport({
        dateFrom: '2026-07-02',
        dateTo: '2026-07-01',
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
