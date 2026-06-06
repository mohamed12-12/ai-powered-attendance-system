import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictError } from '../../../src/modules/shared/errors';
import { BatchProcessingService } from '../../../src/modules/attendance/batch-processing.service';
import { createPrismaMock } from '../test-helpers';
import { parseTimestampCairoLocal } from '../../../src/modules/uploads/upload-parser.utils';
import { dateKeyToUtcDate } from '../../../src/modules/attendance/attendance-date.utils';

const cairo = (value: string): Date => {
  const timestamp = parseTimestampCairoLocal(value);
  if (!timestamp) {
    throw new Error(`Unable to parse Cairo timestamp: ${value}`);
  }

  return timestamp;
};

describe('BatchProcessingService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: BatchProcessingService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new BatchProcessingService(prisma);
  });

  it('processes a ready batch and writes daily attendance rows', async () => {
    vi.mocked(prisma.processingRun.create).mockResolvedValue({
      id: 'run-1',
      status: 'PENDING',
    });
    vi.mocked(prisma.processingRun.findUnique).mockResolvedValue({
      id: 'run-1',
      status: 'PENDING',
    });
    vi.mocked(prisma.processingRun.update).mockResolvedValue({
      id: 'run-1',
      status: 'COMPLETED',
    });
    vi.mocked(prisma.uploadBatch.findUnique).mockResolvedValue({
      id: 'batch-1',
      status: 'READY_TO_PROCESS',
      totalRows: 6,
      validRows: 6,
      errorRows: 0,
      duplicateRows: 0,
    });
    vi.mocked(prisma.uploadBatch.update).mockResolvedValue({
      id: 'batch-1',
      status: 'PROCESSING',
      totalRows: 6,
      validRows: 6,
      errorRows: 0,
      duplicateRows: 0,
    });
    vi.mocked(prisma.employeeFingerprintMapping.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.employee.findUnique).mockResolvedValue({
      id: 'emp-1',
      fingerprintId: 'FP001',
      name: 'Mona',
      departmentId: null,
      jobTitle: null,
      hireDate: null,
      isActive: true,
    });
    vi.mocked(prisma.rawPunch.findMany).mockResolvedValue([
      { fingerprintId: 'FP001', timestamp: cairo('2026-06-07 09:00:00'), punchType: 0 },
      { fingerprintId: 'FP001', timestamp: cairo('2026-06-07 17:00:00'), punchType: 1 },
      { fingerprintId: 'FP001', timestamp: cairo('2026-06-12 09:00:00'), punchType: 0 },
      { fingerprintId: 'FP001', timestamp: cairo('2026-06-12 13:00:00'), punchType: 1 },
      { fingerprintId: 'FP001', timestamp: cairo('2026-06-30 09:00:00'), punchType: 0 },
      { fingerprintId: 'FP001', timestamp: cairo('2026-06-30 17:00:00'), punchType: 1 },
    ]);
    vi.mocked(prisma.systemSetting.findUnique).mockResolvedValue({
      settingKey: 'attendance.required_daily_minutes',
      settingValue: 480,
      description: null,
      updatedById: null,
    });
    vi.mocked(prisma.holiday.findMany).mockResolvedValue([
      { holidayDate: cairo('2026-06-30 00:00:00') },
    ]);
    vi.mocked(prisma.dailyAttendance.upsert).mockResolvedValue({
      id: 'daily-1',
      employeeId: 'emp-1',
      batchId: 'batch-1',
      processingRunId: 'run-1',
      attendanceDate: cairo('2026-06-07 00:00:00'),
      checkIn: cairo('2026-06-07 09:00:00'),
      checkOut: cairo('2026-06-07 17:00:00'),
      workedMinutes: 480,
      requiredMinutes: 480,
      shortageMinutes: 0,
      overtimeMinutes: 0,
      status: 'COMPLETE',
    });

    const result = await service.processBatch({ batchId: 'batch-1', actorUserId: 'user-1' });

    expect(result.status).toBe('COMPLETED');
    expect(result.processedEmployees).toBe(1);
    expect(result.processedDays).toBe(3);
    expect(prisma.processingRun.create).toHaveBeenCalledWith({
      data: {
        batchId: 'batch-1',
        triggeredById: 'user-1',
        triggerType: 'UPLOAD',
        status: 'PENDING',
      },
    });
    expect(prisma.processingRun.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'run-1' }, data: expect.objectContaining({ status: 'COMPLETED' }) }),
    );
    expect(prisma.uploadBatch.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'batch-1' }, data: expect.objectContaining({ status: 'COMPLETED' }) }),
    );
    expect(prisma.dailyAttendance.upsert).toHaveBeenCalledTimes(3);
    const attendanceDates = prisma.dailyAttendance.upsert.mock.calls.map(
      ([args]) => (args as { where: { employeeId_attendanceDate: { attendanceDate: Date } } }).where.employeeId_attendanceDate.attendanceDate.toISOString(),
    );
    expect(attendanceDates).toEqual([
      dateKeyToUtcDate('2026-06-07').toISOString(),
      dateKeyToUtcDate('2026-06-12').toISOString(),
      dateKeyToUtcDate('2026-06-30').toISOString(),
    ]);
  });

  it('fails a processing attempt when the batch is not ready', async () => {
    vi.mocked(prisma.processingRun.create).mockResolvedValue({
      id: 'run-2',
      status: 'PENDING',
    });
    vi.mocked(prisma.processingRun.findUnique).mockResolvedValue({
      id: 'run-2',
      status: 'PENDING',
    });
    vi.mocked(prisma.processingRun.update).mockResolvedValue({
      id: 'run-2',
      status: 'FAILED',
    });
    vi.mocked(prisma.uploadBatch.findUnique).mockResolvedValue({
      id: 'batch-2',
      status: 'NEEDS_MAPPING',
      totalRows: 1,
      validRows: 1,
      errorRows: 0,
      duplicateRows: 0,
    });

    await expect(service.processBatch({ batchId: 'batch-2' })).rejects.toBeInstanceOf(ConflictError);

    expect(prisma.uploadBatch.update).not.toHaveBeenCalled();
    expect(prisma.processingRun.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'run-2' }, data: expect.objectContaining({ status: 'FAILED' }) }),
    );
    expect(prisma.processingError.create).toHaveBeenCalled();
  });
});
