import type { AttendanceStatus } from '../attendance/attendance.types';
import { toCairoDateKey } from '../attendance/attendance-date.utils';
import { ValidationError } from '../shared/errors';
import type { PrismaGateway } from '../shared/prisma-gateway';
import { normalizeReportBoundary, toMonthKey } from './report-date.utils';
import type {
  AttendanceReportRow,
  EmployeeDirectoryEntry,
  MonthlyAttendanceReportRow,
  ReportFilters,
} from './reports.types';

const EXCEPTION_STATUSES: AttendanceStatus[] = ['MISSING_CHECK_IN', 'MISSING_CHECK_OUT', 'SHORTAGE'];

type DailyAttendanceRecord = {
  employeeId: string;
  batchId: string | null;
  processingRunId: string | null;
  attendanceDate: Date;
  checkIn: Date | null;
  checkOut: Date | null;
  workedMinutes: number;
  requiredMinutes: number;
  shortageMinutes: number;
  overtimeMinutes: number;
  status: AttendanceStatus;
};

export class AttendanceReportService {
  constructor(private readonly prisma: PrismaGateway) {}

  async getDailyAttendanceReport(filters: ReportFilters = {}): Promise<AttendanceReportRow[]> {
    const rows = await this.fetchDailyAttendanceRows(filters);
    return this.enrichDailyRows(rows);
  }

  async getMonthlyAttendanceReport(filters: ReportFilters = {}): Promise<MonthlyAttendanceReportRow[]> {
    const rows = await this.fetchDailyAttendanceRows(filters);
    const enriched = await this.enrichDailyRows(rows);
    return this.groupMonthlyRows(enriched);
  }

  async getEmployeeAttendanceReport(filters: ReportFilters = {}): Promise<AttendanceReportRow[]> {
    return this.getDailyAttendanceReport(filters);
  }

  async getExceptionsReport(filters: ReportFilters = {}): Promise<AttendanceReportRow[]> {
    const rows = await this.fetchDailyAttendanceRows({ ...filters, status: null });
    const enriched = await this.enrichDailyRows(rows);
    return enriched.filter((row) => EXCEPTION_STATUSES.includes(row.status));
  }

  async getOvertimeReport(filters: ReportFilters = {}): Promise<AttendanceReportRow[]> {
    const rows = await this.fetchDailyAttendanceRows({ ...filters, status: 'OVERTIME' });
    return this.enrichDailyRows(rows);
  }

  async getShortageReport(filters: ReportFilters = {}): Promise<AttendanceReportRow[]> {
    const rows = await this.fetchDailyAttendanceRows({ ...filters, status: 'SHORTAGE' });
    return this.enrichDailyRows(rows);
  }

  private async fetchDailyAttendanceRows(filters: ReportFilters): Promise<DailyAttendanceRecord[]> {
    const dateFrom = normalizeReportBoundary(filters.dateFrom);
    const dateTo = normalizeReportBoundary(filters.dateTo);

    if (dateFrom && dateTo && dateFrom.getTime() > dateTo.getTime()) {
      throw new ValidationError('date_from cannot be after date_to.');
    }

    const employeeIds = await this.resolveEmployeeIds(filters);

    return (await this.prisma.dailyAttendance.findMany({
      where: {
        ...(dateFrom || dateTo
          ? {
              attendanceDate: {
                ...(dateFrom ? { gte: dateFrom } : {}),
                ...(dateTo ? { lte: dateTo } : {}),
              },
            }
          : {}),
        ...(employeeIds ? { employeeId: { in: employeeIds } } : {}),
        ...(filters.status ? { status: filters.status } : {}),
      },
      orderBy: [{ attendanceDate: 'asc' }, { employeeId: 'asc' }],
    })) as DailyAttendanceRecord[];
  }

  private async resolveEmployeeIds(filters: ReportFilters): Promise<string[] | null> {
    const departmentId = filters.departmentId?.trim();
    const employeeId = filters.employeeId?.trim();

    if (employeeId && departmentId) {
      const employee = await this.prisma.employee.findUnique({
        where: { id: employeeId },
      });

      if (!employee || employee.departmentId !== departmentId) {
        return [];
      }

      return [employeeId];
    }

    if (employeeId) {
      return [employeeId];
    }

    if (!departmentId) {
      return null;
    }

    const employees = (await this.prisma.employee.findMany({
      where: { departmentId },
      orderBy: [{ name: 'asc' }],
    })) as EmployeeDirectoryEntry[];

    return employees.map((employee) => employee.id);
  }

  private async enrichDailyRows(rows: DailyAttendanceRecord[]): Promise<AttendanceReportRow[]> {
    if (rows.length === 0) {
      return [];
    }

    const employeeIds = Array.from(new Set(rows.map((row) => row.employeeId)));
    const employees = (await this.prisma.employee.findMany({
      where: { id: { in: employeeIds } },
    })) as Array<EmployeeDirectoryEntry>;

    const departmentIds = Array.from(
      new Set(employees.map((employee) => employee.departmentId).filter((id): id is string => Boolean(id))),
    );
    const departments = departmentIds.length
      ? ((await this.prisma.department.findMany({
          where: { id: { in: departmentIds } },
        })) as Array<{ id: string; name: string }>)
      : [];

    const employeeMap = new Map(employees.map((employee) => [employee.id, employee]));
    const departmentMap = new Map(departments.map((department) => [department.id, department]));

    return rows.map((row) => {
      const employee = employeeMap.get(row.employeeId);
      const department = employee?.departmentId ? departmentMap.get(employee.departmentId) : null;

      return {
        employeeId: row.employeeId,
        employeeName: employee?.name ?? 'Unknown employee',
        departmentId: employee?.departmentId ?? null,
        departmentName: department?.name ?? null,
        attendanceDate: row.attendanceDate,
        attendanceDateKey: toCairoDateKey(row.attendanceDate),
        checkIn: row.checkIn,
        checkOut: row.checkOut,
        workedMinutes: row.workedMinutes,
        requiredMinutes: row.requiredMinutes,
        shortageMinutes: row.shortageMinutes,
        overtimeMinutes: row.overtimeMinutes,
        status: row.status,
        batchId: row.batchId,
        processingRunId: row.processingRunId,
      };
    });
  }

  private groupMonthlyRows(rows: AttendanceReportRow[]): MonthlyAttendanceReportRow[] {
    const groups = new Map<string, MonthlyAttendanceReportRow>();

    for (const row of rows) {
      const monthKey = toMonthKey(row.attendanceDate);
      const groupKey = `${row.employeeId}|${monthKey}`;
      const existing = groups.get(groupKey);

      if (!existing) {
        groups.set(groupKey, {
          monthKey,
          employeeId: row.employeeId,
          employeeName: row.employeeName,
          departmentId: row.departmentId,
          departmentName: row.departmentName,
          totalDays: 0,
          completeDays: 0,
          weekendDays: 0,
          holidayDays: 0,
          missingCheckInDays: 0,
          missingCheckOutDays: 0,
          shortageDays: 0,
          overtimeDays: 0,
          totalWorkedMinutes: 0,
          totalRequiredMinutes: 0,
          totalShortageMinutes: 0,
          totalOvertimeMinutes: 0,
        });
      }

      const bucket = groups.get(groupKey)!;
      bucket.totalDays += 1;
      bucket.totalWorkedMinutes += row.workedMinutes;
      bucket.totalRequiredMinutes += row.requiredMinutes;
      bucket.totalShortageMinutes += row.shortageMinutes;
      bucket.totalOvertimeMinutes += row.overtimeMinutes;

      switch (row.status) {
        case 'COMPLETE':
          bucket.completeDays += 1;
          break;
        case 'WEEKEND':
          bucket.weekendDays += 1;
          break;
        case 'HOLIDAY':
          bucket.holidayDays += 1;
          break;
        case 'MISSING_CHECK_IN':
          bucket.missingCheckInDays += 1;
          break;
        case 'MISSING_CHECK_OUT':
          bucket.missingCheckOutDays += 1;
          break;
        case 'SHORTAGE':
          bucket.shortageDays += 1;
          break;
        case 'OVERTIME':
          bucket.overtimeDays += 1;
          break;
        default:
          break;
      }
    }

    return Array.from(groups.values()).sort((left, right) => {
      const employeeCompare = left.employeeName.localeCompare(right.employeeName);
      if (employeeCompare !== 0) {
        return employeeCompare;
      }

      return left.monthKey.localeCompare(right.monthKey);
    });
  }
}
