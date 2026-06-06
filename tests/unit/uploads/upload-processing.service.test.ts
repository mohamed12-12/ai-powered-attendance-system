import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UploadProcessingService } from '../../../src/modules/uploads/upload-processing.service';
import { createPrismaMock } from '../test-helpers';

describe('UploadProcessingService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: UploadProcessingService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new UploadProcessingService(prisma);
  });

  it('processes a mapped CSV upload and becomes READY_TO_PROCESS', async () => {
    vi.mocked(prisma.uploadBatch.findUnique).mockResolvedValue({ id: 'batch-1' });
    vi.mocked(prisma.uploadBatch.update).mockResolvedValue({
      id: 'batch-1',
      status: 'READY_TO_PROCESS',
    });
    vi.mocked(prisma.employee.findUnique).mockResolvedValue({
      id: 'emp-1',
      fingerprintId: 'FP001',
    });
    vi.mocked(prisma.device.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.rawPunch.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.rawPunch.create).mockResolvedValue({ id: 'raw-1' });
    vi.mocked(prisma.unknownFingerprint.upsert).mockResolvedValue({
      id: 'uf-1',
      fingerprintId: 'FP001',
    });

    const result = await service.processUpload(
      'batch-1',
      'attendance.csv',
      [
        'fingerprint_id,timestamp,device_id,punch_type,verify_type,reserved',
        'FP001,2026-06-07T09:00:00.000Z,DEV-1,0,1,',
      ].join('\n'),
    );

    expect(result.status).toBe('READY_TO_PROCESS');
    expect(result.validRows).toBe(1);
    expect(prisma.uploadBatch.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'batch-1' },
        data: expect.objectContaining({ status: 'READY_TO_PROCESS' }),
      }),
    );
  });

  it('processes a DAT upload with positional columns', async () => {
    vi.mocked(prisma.uploadBatch.findUnique).mockResolvedValue({ id: 'batch-1' });
    vi.mocked(prisma.uploadBatch.update).mockResolvedValue({
      id: 'batch-1',
      status: 'READY_TO_PROCESS',
    });
    vi.mocked(prisma.employee.findUnique).mockResolvedValue({
      id: 'emp-1',
      fingerprintId: '13',
    });
    vi.mocked(prisma.device.findUnique).mockImplementation((args) => {
      const where = args?.where as Record<string, string> | undefined;
      if (where && 'id' in where) {
        return Promise.resolve(null);
      }

      if (where && 'deviceCode' in where) {
        return Promise.resolve({
          id: 'device-1',
          deviceCode: '1',
          name: 'Main Reader',
          location: null,
          isActive: true,
        });
      }

      return Promise.resolve(null);
    });
    vi.mocked(prisma.rawPunch.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.rawPunch.create).mockResolvedValue({ id: 'raw-1' });
    vi.mocked(prisma.unknownFingerprint.upsert).mockResolvedValue({
      id: 'uf-1',
      fingerprintId: '13',
    });

    const result = await service.processUpload(
      'batch-1',
      'attendance.dat',
      [
        '13\t2026-05-03 07:35:18\t1\t0\t1\t0',
        '13\t2026-05-03 17:00:00\t1\t1\t1\t0',
      ].join('\n'),
    );

    expect(result.status).toBe('READY_TO_PROCESS');
    expect(result.validRows).toBe(2);
    expect(prisma.rawPunch.create).toHaveBeenCalledTimes(2);
    expect(prisma.rawPunch.create).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        data: expect.objectContaining({
          fingerprintId: '13',
          deviceId: 'device-1',
          punchType: 0,
          rawData: expect.objectContaining({
            device_id: '1',
            verify_type: '1',
            reserved: '0',
          }),
        }),
      }),
    );
  });

  it('marks unknown fingerprints as NEEDS_MAPPING', async () => {
    vi.mocked(prisma.uploadBatch.findUnique).mockResolvedValue({ id: 'batch-1' });
    vi.mocked(prisma.uploadBatch.update).mockResolvedValue({
      id: 'batch-1',
      status: 'NEEDS_MAPPING',
    });
    vi.mocked(prisma.employee.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.device.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.rawPunch.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.rawPunch.create).mockResolvedValue({ id: 'raw-1' });
    vi.mocked(prisma.unknownFingerprint.upsert).mockResolvedValue({
      id: 'uf-1',
      fingerprintId: 'FP999',
    });

    const result = await service.processUpload(
      'batch-1',
      'attendance.csv',
      [
        'fingerprint_id,timestamp,device_id,punch_type,verify_type,reserved',
        'FP999,2026-06-07T09:00:00.000Z,DEV-1,0,1,',
      ].join('\n'),
    );

    expect(result.status).toBe('NEEDS_MAPPING');
    expect(result.unknownFingerprints).toEqual(['FP999']);
  });

  it('records duplicate rows without failing the batch', async () => {
    vi.mocked(prisma.uploadBatch.findUnique).mockResolvedValue({ id: 'batch-1' });
    vi.mocked(prisma.uploadBatch.update).mockResolvedValue({
      id: 'batch-1',
      status: 'READY_TO_PROCESS',
    });
    vi.mocked(prisma.employee.findUnique).mockResolvedValue({
      id: 'emp-1',
      fingerprintId: 'FP001',
    });
    vi.mocked(prisma.device.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.rawPunch.findUnique).mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    vi.mocked(prisma.rawPunch.create).mockResolvedValue({ id: 'raw-1' });

    const result = await service.processUpload(
      'batch-1',
      'attendance.csv',
      [
        'fingerprint_id,timestamp,device_id,punch_type,verify_type,reserved',
        'FP001,2026-06-07T09:00:00.000Z,DEV-1,0,1,',
        'FP001,2026-06-07T09:00:00.000Z,DEV-1,0,1,',
      ].join('\n'),
    );

    expect(result.status).toBe('READY_TO_PROCESS');
    expect(result.duplicateRows).toBe(1);
    expect(prisma.uploadRowError.createMany).toHaveBeenCalled();
  });

  it('keeps the batch ready when row validation errors coexist with valid rows', async () => {
    vi.mocked(prisma.uploadBatch.findUnique).mockResolvedValue({ id: 'batch-1' });
    vi.mocked(prisma.uploadBatch.update).mockResolvedValue({
      id: 'batch-1',
      status: 'READY_TO_PROCESS',
    });
    vi.mocked(prisma.employee.findUnique).mockResolvedValueOnce({
      id: 'emp-1',
      fingerprintId: 'FP001',
    });
    vi.mocked(prisma.employee.findUnique).mockResolvedValueOnce({
      id: 'emp-2',
      fingerprintId: 'FP002',
    });
    vi.mocked(prisma.device.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.rawPunch.findUnique).mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    vi.mocked(prisma.rawPunch.create).mockResolvedValue({ id: 'raw-1' });

    const result = await service.processUpload(
      'batch-1',
      'attendance.csv',
      [
        'fingerprint_id,timestamp,device_id,punch_type,verify_type,reserved',
        'FP001,2026-06-07T09:00:00.000Z,DEV-1,0,1,',
        'FP002,bad-date,DEV-1,0,1,',
      ].join('\n'),
    );

    expect(result.status).toBe('READY_TO_PROCESS');
    expect(result.validRows).toBe(1);
    expect(result.errorRows).toBe(1);
  });

  it('stores processing errors for unsupported file types', async () => {
    vi.mocked(prisma.uploadBatch.findUnique).mockResolvedValue({ id: 'batch-1' });
    vi.mocked(prisma.uploadBatch.update).mockResolvedValue({
      id: 'batch-1',
      status: 'FAILED',
    });

    const result = await service.processUpload('batch-1', 'attendance.pdf', 'ignored');

    expect(result.status).toBe('FAILED');
    expect(prisma.processingError.createMany).toHaveBeenCalled();
  });
});
