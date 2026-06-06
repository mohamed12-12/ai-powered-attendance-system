import { ValidationError } from '../shared/errors';
import { AI_DISCLAIMER, type AiExplanationInput, type AiExplanationResult, type AllowedAiRow } from './ai-explanation.types';
import type { AiTextProvider } from './ai-provider';

const MAX_ROWS_IN_PROMPT = 40;

const SERIALIZED_STATUSES = [
  'MISSING_CHECK_IN',
  'MISSING_CHECK_OUT',
  'SHORTAGE',
  'COMPLETE',
  'OVERTIME',
  'WEEKEND',
  'HOLIDAY',
  'NOT_PROCESSED',
] as const;

export class AiExplanationService {
  constructor(private readonly provider: AiTextProvider) {}

  async summarizeReport(input: Omit<AiExplanationInput, 'kind'>): Promise<AiExplanationResult> {
    return this.generateExplanation({ ...input, kind: 'report-summary' });
  }

  async explainExceptions(input: Omit<AiExplanationInput, 'kind'>): Promise<AiExplanationResult> {
    return this.generateExplanation({ ...input, kind: 'exception-explanation' });
  }

  async explainAnomalies(input: Omit<AiExplanationInput, 'kind'>): Promise<AiExplanationResult> {
    return this.generateExplanation({ ...input, kind: 'anomaly-explanation' });
  }

  private async generateExplanation(input: AiExplanationInput): Promise<AiExplanationResult> {
    if (input.rows.length === 0) {
      return this.buildMissingDataResponse(input);
    }

    const prompt = this.buildPrompt(input);
    const generated = await this.provider.generateText(prompt);
    const explanation = `${AI_DISCLAIMER}\n\n${generated.trim()}`;

    return {
      kind: input.kind,
      report: input.report,
      disclaimer: AI_DISCLAIMER,
      explanation,
      rowCount: input.rows.length,
      summaryMetrics: input.summaryMetrics,
    };
  }

  private buildMissingDataResponse(input: AiExplanationInput): AiExplanationResult {
    const explanation = `${AI_DISCLAIMER}\n\nData is missing. Please run the report first or widen the report filters.`;

    return {
      kind: input.kind,
      report: input.report,
      disclaimer: AI_DISCLAIMER,
      explanation,
      rowCount: 0,
      summaryMetrics: input.summaryMetrics,
    };
  }

  private buildPrompt(input: AiExplanationInput): string {
    const safeRows = this.serializeRows(input.rows);

    const payload = {
      kind: input.kind,
      report: input.report,
      filters: this.serializeFilters(input.filters),
      summaryMetrics: input.summaryMetrics,
      rowCount: input.rows.length,
      truncated: input.rows.length > MAX_ROWS_IN_PROMPT,
      rows: safeRows,
    };

    return [
      'You are an HR analytics assistant explaining already-calculated attendance reports.',
      'Use only the provided calculated attendance data.',
      'Do not calculate attendance, overtime, shortage, check-in times, or check-out times.',
      'Do not infer facts that are not present in the payload.',
      'Do not mention raw punches, upload files, device logs, database credentials, or hidden system settings.',
      'If the payload is insufficient, say data is missing and ask HR to run the report first.',
      'Keep the explanation concise, operational, and grounded in the provided records.',
      'Focus on what HR can understand from the data, not on policy changes or payroll advice.',
      'Write 3 to 6 short bullet points.',
      '',
      'Payload:',
      JSON.stringify(payload, null, 2),
    ].join('\n');
  }

  private serializeFilters(filters: AiExplanationInput['filters']): Record<string, string | null> {
    return {
      dateFrom: this.stringifyNullable(filters.dateFrom),
      dateTo: this.stringifyNullable(filters.dateTo),
      employeeId: this.stringifyNullable(filters.employeeId),
      departmentId: this.stringifyNullable(filters.departmentId),
      status: this.stringifyNullable(filters.status),
    };
  }

  private stringifyNullable(value: unknown): string | null {
    if (value instanceof Date) {
      return value.toISOString();
    }

    if (typeof value === 'string') {
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : null;
    }

    return value == null ? null : String(value);
  }

  private serializeRows(rows: AllowedAiRow[]): Array<Record<string, unknown>> {
    return rows.slice(0, MAX_ROWS_IN_PROMPT).map((row) => {
      if ('monthKey' in row) {
        return {
          monthKey: row.monthKey,
          employeeId: row.employeeId,
          employeeName: row.employeeName,
          departmentId: row.departmentId,
          departmentName: row.departmentName,
          totalDays: row.totalDays,
          completeDays: row.completeDays,
          weekendDays: row.weekendDays,
          holidayDays: row.holidayDays,
          missingCheckInDays: row.missingCheckInDays,
          missingCheckOutDays: row.missingCheckOutDays,
          shortageDays: row.shortageDays,
          overtimeDays: row.overtimeDays,
          totalWorkedMinutes: row.totalWorkedMinutes,
          totalRequiredMinutes: row.totalRequiredMinutes,
          totalShortageMinutes: row.totalShortageMinutes,
          totalOvertimeMinutes: row.totalOvertimeMinutes,
        };
      }

      if (!SERIALIZED_STATUSES.includes(row.status)) {
        throw new ValidationError('Unsupported attendance status for AI explanation payload.');
      }

      return {
        employeeId: row.employeeId,
        employeeName: row.employeeName,
        departmentId: row.departmentId,
        departmentName: row.departmentName,
        attendanceDateKey: row.attendanceDateKey,
        checkIn: row.checkIn ? row.checkIn.toISOString() : null,
        checkOut: row.checkOut ? row.checkOut.toISOString() : null,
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
}
