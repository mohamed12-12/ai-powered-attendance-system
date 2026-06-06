import type { AttendanceReportRow, MonthlyAttendanceReportRow, ReportFilters } from '../reports/reports.types';
import { AttendanceReportService } from '../reports/attendance-report.service';
import type { AiExplanationService } from './ai-explanation.service';
import type { AiExplanationResult, AiReportKind } from './ai-explanation.types';

type ReportRows = AttendanceReportRow[] | MonthlyAttendanceReportRow[];

export class AiReportExplanationService {
  constructor(
    private readonly reports: AttendanceReportService,
    private readonly ai: AiExplanationService,
  ) {}

  async summarizeReport(input: { report: AiReportKind; filters?: ReportFilters }): Promise<AiExplanationResult> {
    const filters = input.filters ?? {};
    const rows = await this.getReportRows(input.report, filters);
    return this.ai.summarizeReport({
      report: input.report,
      filters,
      rows,
      summaryMetrics: this.buildSummaryMetrics(input.report, rows),
    });
  }

  async explainExceptions(filters: ReportFilters = {}): Promise<AiExplanationResult> {
    const rows = await this.reports.getExceptionsReport(filters);
    return this.ai.explainExceptions({
      report: 'exceptions',
      filters,
      rows,
      summaryMetrics: this.buildExceptionMetrics(rows),
    });
  }

  async explainAnomalies(filters: ReportFilters = {}): Promise<AiExplanationResult> {
    const rows = await this.reports.getDailyAttendanceReport(filters);
    return this.ai.explainAnomalies({
      report: 'daily',
      filters,
      rows,
      summaryMetrics: this.buildAnomalyMetrics(rows),
    });
  }

  private async getReportRows(report: AiReportKind, filters: ReportFilters): Promise<ReportRows> {
    switch (report) {
      case 'daily':
        return this.reports.getDailyAttendanceReport(filters);
      case 'monthly':
        return this.reports.getMonthlyAttendanceReport(filters);
      case 'employee':
        return this.reports.getEmployeeAttendanceReport(filters);
      case 'exceptions':
        return this.reports.getExceptionsReport(filters);
      case 'overtime':
        return this.reports.getOvertimeReport(filters);
      case 'shortage':
        return this.reports.getShortageReport(filters);
      default:
        return this.reports.getDailyAttendanceReport(filters);
    }
  }

  private buildSummaryMetrics(report: AiReportKind, rows: ReportRows): Record<string, unknown> {
    if (report === 'monthly') {
      return this.buildMonthlySummaryMetrics(rows as MonthlyAttendanceReportRow[]);
    }

    return this.buildDailySummaryMetrics(rows as AttendanceReportRow[]);
  }

  private buildDailySummaryMetrics(rows: AttendanceReportRow[]): Record<string, unknown> {
    const statusCounts = this.countStatuses(rows);
    const uniqueEmployees = new Set(rows.map((row) => row.employeeId));

    return {
      uniqueEmployees: uniqueEmployees.size,
      totalWorkedMinutes: rows.reduce((sum, row) => sum + row.workedMinutes, 0),
      totalRequiredMinutes: rows.reduce((sum, row) => sum + row.requiredMinutes, 0),
      totalShortageMinutes: rows.reduce((sum, row) => sum + row.shortageMinutes, 0),
      totalOvertimeMinutes: rows.reduce((sum, row) => sum + row.overtimeMinutes, 0),
      statusCounts,
      firstDate: rows[0]?.attendanceDateKey ?? null,
      lastDate: rows.at(-1)?.attendanceDateKey ?? null,
    };
  }

  private buildMonthlySummaryMetrics(rows: MonthlyAttendanceReportRow[]): Record<string, unknown> {
    const uniqueEmployees = new Set(rows.map((row) => row.employeeId));

    return {
      uniqueEmployees: uniqueEmployees.size,
      totalDays: rows.reduce((sum, row) => sum + row.totalDays, 0),
      totalWorkedMinutes: rows.reduce((sum, row) => sum + row.totalWorkedMinutes, 0),
      totalRequiredMinutes: rows.reduce((sum, row) => sum + row.totalRequiredMinutes, 0),
      totalShortageMinutes: rows.reduce((sum, row) => sum + row.totalShortageMinutes, 0),
      totalOvertimeMinutes: rows.reduce((sum, row) => sum + row.totalOvertimeMinutes, 0),
      completeDays: rows.reduce((sum, row) => sum + row.completeDays, 0),
      weekendDays: rows.reduce((sum, row) => sum + row.weekendDays, 0),
      holidayDays: rows.reduce((sum, row) => sum + row.holidayDays, 0),
      missingCheckInDays: rows.reduce((sum, row) => sum + row.missingCheckInDays, 0),
      missingCheckOutDays: rows.reduce((sum, row) => sum + row.missingCheckOutDays, 0),
      shortageDays: rows.reduce((sum, row) => sum + row.shortageDays, 0),
      overtimeDays: rows.reduce((sum, row) => sum + row.overtimeDays, 0),
      firstMonth: rows[0]?.monthKey ?? null,
      lastMonth: rows.at(-1)?.monthKey ?? null,
    };
  }

  private buildExceptionMetrics(rows: AttendanceReportRow[]): Record<string, unknown> {
    const statusCounts = this.countStatuses(rows);

    return {
      uniqueEmployees: new Set(rows.map((row) => row.employeeId)).size,
      statusCounts,
      missingCheckInCount: statusCounts.MISSING_CHECK_IN ?? 0,
      missingCheckOutCount: statusCounts.MISSING_CHECK_OUT ?? 0,
      shortageCount: statusCounts.SHORTAGE ?? 0,
      totalShortageMinutes: rows.reduce((sum, row) => sum + row.shortageMinutes, 0),
    };
  }

  private buildAnomalyMetrics(rows: AttendanceReportRow[]): Record<string, unknown> {
    const highestOvertime = rows
      .filter((row) => row.overtimeMinutes > 0)
      .sort((left, right) => right.overtimeMinutes - left.overtimeMinutes)[0];
    const highestShortage = rows
      .filter((row) => row.shortageMinutes > 0)
      .sort((left, right) => right.shortageMinutes - left.shortageMinutes)[0];

    return {
      ...this.buildDailySummaryMetrics(rows),
      highestOvertime: highestOvertime
        ? {
            employeeName: highestOvertime.employeeName,
            attendanceDateKey: highestOvertime.attendanceDateKey,
            overtimeMinutes: highestOvertime.overtimeMinutes,
          }
        : null,
      highestShortage: highestShortage
        ? {
            employeeName: highestShortage.employeeName,
            attendanceDateKey: highestShortage.attendanceDateKey,
            shortageMinutes: highestShortage.shortageMinutes,
          }
        : null,
    };
  }

  private countStatuses(rows: AttendanceReportRow[]): Record<string, number> {
    return rows.reduce<Record<string, number>>((accumulator, row) => {
      accumulator[row.status] = (accumulator[row.status] ?? 0) + 1;
      return accumulator;
    }, {});
  }
}
