import type { AttendanceReportRow, MonthlyAttendanceReportRow, ReportFilters } from '../reports/reports.types';

export const AI_DISCLAIMER = 'This explanation is based on calculated attendance records.';

export type AiReportKind = 'daily' | 'monthly' | 'employee' | 'exceptions' | 'overtime' | 'shortage';

export type AiExplanationKind = 'report-summary' | 'exception-explanation' | 'anomaly-explanation';

export type AllowedAiRow = AttendanceReportRow | MonthlyAttendanceReportRow;

export interface AiExplanationInput {
  kind: AiExplanationKind;
  report: AiReportKind;
  filters: ReportFilters;
  rows: AllowedAiRow[];
  summaryMetrics: Record<string, unknown>;
}

export interface AiExplanationResult {
  kind: AiExplanationKind;
  report: AiReportKind;
  disclaimer: string;
  explanation: string;
  rowCount: number;
  summaryMetrics: Record<string, unknown>;
}
