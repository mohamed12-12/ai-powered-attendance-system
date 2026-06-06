import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Buffer } from 'node:buffer';
import { createPrismaMock } from '../test-helpers';
import { dateKeyToUtcDate } from '../../../src/modules/attendance/attendance-date.utils';

let prismaMock = createPrismaMock();
const aiServiceMock = {
  summarizeReport: vi.fn().mockResolvedValue({
    kind: 'report-summary',
    report: 'daily',
    disclaimer: 'This explanation is based on calculated attendance records.',
    explanation: 'This explanation is based on calculated attendance records.\n\n- Summary',
    rowCount: 1,
    summaryMetrics: { uniqueEmployees: 1 },
  }),
  explainExceptions: vi.fn().mockResolvedValue({
    kind: 'exception-explanation',
    report: 'exceptions',
    disclaimer: 'This explanation is based on calculated attendance records.',
    explanation: 'This explanation is based on calculated attendance records.\n\n- Exception summary',
    rowCount: 1,
    summaryMetrics: { shortageCount: 1 },
  }),
  explainAnomalies: vi.fn().mockResolvedValue({
    kind: 'anomaly-explanation',
    report: 'daily',
    disclaimer: 'This explanation is based on calculated attendance records.',
    explanation: 'This explanation is based on calculated attendance records.\n\n- Anomaly summary',
    rowCount: 1,
    summaryMetrics: { totalOvertimeMinutes: 60 },
  }),
};

vi.mock('@/lib/prisma', () => ({
  get prisma() {
    return prismaMock;
  },
  get prismaGateway() {
    return prismaMock;
  },
}));

vi.mock('@/lib/ai-service', () => ({
  createAiReportExplanationService: vi.fn(() => aiServiceMock),
}));

vi.mock('../../../src/modules/attendance/batch-processing.service', () => ({
  BatchProcessingService: vi.fn().mockImplementation(() => ({
    processBatch: vi.fn().mockResolvedValue({
      processingRunId: 'run-1',
      batchId: 'batch-1',
      status: 'COMPLETED',
      processedEmployees: 1,
      processedDays: 1,
    }),
  })),
}));

import { GET as getEmployees, POST as postEmployees } from '../../../app/api/employees/route';
import { POST as postUpload } from '../../../app/api/uploads/route';
import { POST as processUploadBatch } from '../../../app/api/uploads/[id]/process/route';
import { GET as getUnknownFingerprints } from '../../../app/api/unknown-fingerprints/route';
import { GET as getDailyReport } from '../../../app/api/reports/daily/route';
import { GET as getExportExcel } from '../../../app/api/reports/export/excel/route';
import { POST as postAiReportSummary } from '../../../app/api/ai/report-summary/route';
import { POST as postAiExceptionExplanation } from '../../../app/api/ai/exception-explanation/route';
import { POST as postAiAnomalyExplanation } from '../../../app/api/ai/anomaly-explanation/route';

const buildJsonRequest = (url: string, body: unknown, method = 'POST'): Request =>
  new Request(url, {
    method,
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });

const reportDataset = [
  {
    employeeId: 'emp-1',
    batchId: 'batch-1',
    processingRunId: 'run-1',
    attendanceDate: dateKeyToUtcDate('2026-06-07'),
    checkIn: new Date('2026-06-07T09:00:00.000Z'),
    checkOut: new Date('2026-06-07T17:00:00.000Z'),
    workedMinutes: 480,
    requiredMinutes: 480,
    shortageMinutes: 0,
    overtimeMinutes: 0,
    status: 'COMPLETE' as const,
  },
];

beforeEach(() => {
  prismaMock = createPrismaMock();
  aiServiceMock.summarizeReport.mockClear();
  aiServiceMock.explainExceptions.mockClear();
  aiServiceMock.explainAnomalies.mockClear();
});

describe('API routes', () => {
  it('creates an employee', async () => {
    vi.mocked(prismaMock.employee.create).mockResolvedValue({
      id: 'emp-1',
      fingerprintId: 'FP001',
      name: 'Mona',
      departmentId: null,
      jobTitle: null,
      hireDate: null,
      isActive: true,
    });

    const response = await postEmployees(
      buildJsonRequest('http://localhost/api/employees', { name: 'Mona', fingerprintId: 'FP001' }),
    );

    expect(response.status).toBe(201);
    const payload = await response.json();
    expect(payload.data).toMatchObject({ id: 'emp-1', name: 'Mona' });
  });

  it('uploads and processes a batch', async () => {
    const batch = {
      id: 'batch-1',
      fileName: 'attendance.csv',
      fileType: 'csv',
      uploadedById: null,
      status: 'UPLOADED',
      totalRows: 0,
      validRows: 0,
      errorRows: 0,
      duplicateRows: 0,
    };

    vi.mocked(prismaMock.uploadBatch.create).mockResolvedValue(batch);
    vi.mocked(prismaMock.uploadBatch.findUnique).mockImplementation(async (args?: Record<string, unknown>) => {
      const where = (args?.where ?? {}) as Record<string, unknown>;
      return where.id === 'batch-1' ? batch : null;
    });
    vi.mocked(prismaMock.uploadBatch.update).mockResolvedValue({
      ...batch,
      status: 'READY_TO_PROCESS',
    });
    vi.mocked(prismaMock.rawPunch.findUnique).mockResolvedValue(null);
    vi.mocked(prismaMock.rawPunch.create).mockResolvedValue({
      id: 'raw-1',
      batchId: 'batch-1',
      fingerprintId: 'FP001',
      timestamp: new Date('2026-06-07T06:00:00.000Z'),
      punchType: 0,
      deviceId: null,
      sourceHash: 'hash-1',
      isDuplicate: false,
      rawData: {},
      createdAt: new Date(),
    });
    vi.mocked(prismaMock.employee.findUnique).mockResolvedValue({
      id: 'emp-1',
      fingerprintId: 'FP001',
      name: 'Mona',
      departmentId: null,
      jobTitle: null,
      hireDate: null,
      isActive: true,
    });
    vi.mocked(prismaMock.rawPunch.createMany).mockResolvedValue({ count: 1 });
    vi.mocked(prismaMock.unknownFingerprint.findMany).mockResolvedValue([]);
    vi.mocked(prismaMock.dailyAttendance.upsert).mockResolvedValue({
      id: 'daily-1',
      employeeId: 'emp-1',
      batchId: 'batch-1',
      processingRunId: 'run-1',
      attendanceDate: dateKeyToUtcDate('2026-06-07'),
      checkIn: new Date('2026-06-07T09:00:00.000Z'),
      checkOut: new Date('2026-06-07T17:00:00.000Z'),
      workedMinutes: 480,
      requiredMinutes: 480,
      shortageMinutes: 0,
      overtimeMinutes: 0,
      status: 'COMPLETE',
    });
    vi.mocked(prismaMock.processingRun.create).mockResolvedValue({
      id: 'run-1',
      batchId: 'batch-1',
      triggeredById: null,
      triggerType: 'UPLOAD',
      status: 'PENDING',
      dateFrom: null,
      dateTo: null,
      startedAt: null,
      completedAt: null,
    });
    vi.mocked(prismaMock.processingRun.findUnique).mockResolvedValue({
      id: 'run-1',
      batchId: 'batch-1',
      triggeredById: null,
      triggerType: 'UPLOAD',
      status: 'PENDING',
      dateFrom: null,
      dateTo: null,
      startedAt: null,
      completedAt: null,
    });
    vi.mocked(prismaMock.processingRun.update).mockResolvedValue({
      id: 'run-1',
      batchId: 'batch-1',
      triggeredById: null,
      triggerType: 'UPLOAD',
      status: 'COMPLETED',
      dateFrom: null,
      dateTo: null,
      startedAt: null,
      completedAt: new Date(),
    });

    const form = new FormData();
    form.append(
      'file',
      new File(['fingerprint_id,timestamp,punch_type\nFP001,2026-06-07 09:00:00,0\n'], 'attendance.csv', {
        type: 'text/csv',
      }),
    );

    const response = await postUpload(new Request('http://localhost/api/uploads', { method: 'POST', body: form }));

    expect(response.status).toBe(201);
    const payload = await response.json();
    expect(payload.data.processing.status).toBe('READY_TO_PROCESS');
  });

  it('returns a daily report from calculated attendance rows', async () => {
    vi.mocked(prismaMock.dailyAttendance.findMany).mockResolvedValue(reportDataset);
    vi.mocked(prismaMock.employee.findMany).mockResolvedValue([
      { id: 'emp-1', name: 'Mona', departmentId: 'dep-1' },
    ]);
    vi.mocked(prismaMock.department.findMany).mockResolvedValue([{ id: 'dep-1', name: 'Sales' }]);

    const response = await getDailyReport(
      new Request('http://localhost/api/reports/daily?dateFrom=2026-06-01&dateTo=2026-06-30'),
    );

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.data).toHaveLength(1);
    expect(payload.data[0]).toMatchObject({
      employeeId: 'emp-1',
      status: 'COMPLETE',
      departmentName: 'Sales',
    });
  });

  it('exports an excel workbook from report rows', async () => {
    vi.mocked(prismaMock.dailyAttendance.findMany).mockResolvedValue(reportDataset);
    vi.mocked(prismaMock.employee.findMany).mockResolvedValue([
      { id: 'emp-1', name: 'Mona', departmentId: 'dep-1' },
    ]);
    vi.mocked(prismaMock.department.findMany).mockResolvedValue([{ id: 'dep-1', name: 'Sales' }]);

    const response = await getExportExcel(
      new Request('http://localhost/api/reports/export/excel?report=daily&dateFrom=2026-06-01&dateTo=2026-06-30'),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    const bytes = Buffer.from(await response.arrayBuffer());
    expect(bytes.length).toBeGreaterThan(0);
  });

  it('lists unresolved unknown fingerprints for a batch', async () => {
    vi.mocked(prismaMock.uploadBatch.findUnique).mockResolvedValue({
      id: 'batch-1',
      fileName: 'attendance.csv',
      fileType: 'csv',
      uploadedById: null,
      status: 'NEEDS_MAPPING',
      totalRows: 1,
      validRows: 1,
      errorRows: 0,
      duplicateRows: 0,
    });
    vi.mocked(prismaMock.rawPunch.findMany).mockResolvedValue([
      { fingerprintId: 'FP001' },
    ] as never);
    vi.mocked(prismaMock.unknownFingerprint.findMany).mockResolvedValue([
      {
        fingerprintId: 'FP001',
        firstSeenAt: new Date('2026-06-07T09:00:00.000Z'),
        lastSeenAt: new Date('2026-06-07T09:00:00.000Z'),
        resolvedAt: null,
        mappedEmployeeId: null,
        status: 'UNRESOLVED',
      },
    ]);

    const response = await getUnknownFingerprints(
      new Request('http://localhost/api/unknown-fingerprints?batchId=batch-1'),
    );

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.data).toHaveLength(1);
    expect(payload.data[0]).toMatchObject({ fingerprintId: 'FP001', status: 'UNRESOLVED' });
  });

  it('processes a ready batch through the API', async () => {
    vi.mocked(prismaMock.processingRun.create).mockResolvedValue({
      id: 'run-1',
      batchId: 'batch-1',
      triggeredById: null,
      triggerType: 'UPLOAD',
      status: 'PENDING',
      dateFrom: null,
      dateTo: null,
      startedAt: null,
      completedAt: null,
    });
    vi.mocked(prismaMock.processingRun.update).mockResolvedValue({
      id: 'run-1',
      batchId: 'batch-1',
      triggeredById: null,
      triggerType: 'UPLOAD',
      status: 'COMPLETED',
      dateFrom: null,
      dateTo: null,
      startedAt: new Date(),
      completedAt: new Date(),
    });
    vi.mocked(prismaMock.uploadBatch.findUnique).mockResolvedValue({
      id: 'batch-1',
      fileName: 'attendance.csv',
      fileType: 'csv',
      uploadedById: null,
      status: 'READY_TO_PROCESS',
      totalRows: 1,
      validRows: 1,
      errorRows: 0,
      duplicateRows: 0,
    });
    vi.mocked(prismaMock.uploadBatch.update).mockResolvedValue({
      id: 'batch-1',
      fileName: 'attendance.csv',
      fileType: 'csv',
      uploadedById: null,
      status: 'PROCESSING',
      totalRows: 1,
      validRows: 1,
      errorRows: 0,
      duplicateRows: 0,
    });
    vi.mocked(prismaMock.rawPunch.findMany).mockResolvedValue([
      { fingerprintId: 'FP001', timestamp: new Date('2026-06-07T06:00:00.000Z'), punchType: 0 },
      { fingerprintId: 'FP001', timestamp: new Date('2026-06-07T14:00:00.000Z'), punchType: 1 },
    ] as never);
    vi.mocked(prismaMock.employeeFingerprintMapping.findUnique).mockResolvedValue(null);
    vi.mocked(prismaMock.employee.findUnique).mockResolvedValue({
      id: 'emp-1',
      fingerprintId: 'FP001',
      name: 'Mona',
      departmentId: null,
      jobTitle: null,
      hireDate: null,
      isActive: true,
    });
    vi.mocked(prismaMock.holiday.findMany).mockResolvedValue([]);
    vi.mocked(prismaMock.systemSetting.findUnique).mockResolvedValue({
      settingKey: 'attendance.required_daily_minutes',
      settingValue: 480,
      description: null,
      updatedById: null,
    });
    vi.mocked(prismaMock.dailyAttendance.upsert).mockResolvedValue({
      id: 'daily-1',
      employeeId: 'emp-1',
      batchId: 'batch-1',
      processingRunId: 'run-1',
      attendanceDate: new Date('2026-06-07T00:00:00.000Z'),
      checkIn: new Date('2026-06-07T06:00:00.000Z'),
      checkOut: new Date('2026-06-07T14:00:00.000Z'),
      workedMinutes: 480,
      requiredMinutes: 480,
      shortageMinutes: 0,
      overtimeMinutes: 0,
      status: 'COMPLETE',
    });

    const response = await processUploadBatch(
      buildJsonRequest('http://localhost/api/uploads/batch-1/process', {}),
      { params: Promise.resolve({ id: 'batch-1' }) },
    );

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.data.status).toBe('COMPLETED');
  });

  it('returns an AI summary for the selected report', async () => {
    const response = await postAiReportSummary(
      buildJsonRequest('http://localhost/api/ai/report-summary', {
        report: 'daily',
        filters: {
          dateFrom: '2026-06-01',
          dateTo: '2026-06-30',
        },
      }),
    );

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.data).toMatchObject({
      kind: 'report-summary',
      report: 'daily',
    });
    expect(aiServiceMock.summarizeReport).toHaveBeenCalledWith({
      report: 'daily',
      filters: {
        dateFrom: '2026-06-01',
        dateTo: '2026-06-30',
      },
    });
  });

  it('returns an AI exception explanation', async () => {
    const response = await postAiExceptionExplanation(
      buildJsonRequest('http://localhost/api/ai/exception-explanation', {
        filters: {
          departmentId: 'dep-1',
        },
      }),
    );

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.data).toMatchObject({
      kind: 'exception-explanation',
      report: 'exceptions',
    });
    expect(aiServiceMock.explainExceptions).toHaveBeenCalledWith({
      departmentId: 'dep-1',
    });
  });

  it('returns an AI anomaly explanation', async () => {
    const response = await postAiAnomalyExplanation(
      buildJsonRequest('http://localhost/api/ai/anomaly-explanation', {
        filters: {
          employeeId: 'emp-1',
        },
      }),
    );

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.data).toMatchObject({
      kind: 'anomaly-explanation',
      report: 'daily',
    });
    expect(aiServiceMock.explainAnomalies).toHaveBeenCalledWith({
      employeeId: 'emp-1',
    });
  });
});
