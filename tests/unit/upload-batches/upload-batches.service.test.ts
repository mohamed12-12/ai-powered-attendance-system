import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError, ValidationError } from '../../../src/modules/shared/errors';
import { UploadBatchesService } from '../../../src/modules/upload-batches/upload-batches.service';
import { createPrismaMock } from '../test-helpers';

describe('UploadBatchesService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: UploadBatchesService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new UploadBatchesService(prisma);
  });

  it('creates a batch in UPLOADED status', async () => {
    vi.mocked(prisma.uploadBatch.create).mockResolvedValue({
      id: 'batch-1',
      fileName: 'attendance.csv',
      fileType: 'csv',
      uploadedById: '00000000-0000-0000-0000-000000000001',
      status: 'UPLOADED',
      totalRows: 0,
      validRows: 0,
      errorRows: 0,
      duplicateRows: 0,
    });

    const batch = await service.createBatch({
      fileName: 'attendance.csv',
      fileType: 'csv',
      uploadedById: '00000000-0000-0000-0000-000000000001',
    });

    expect(batch.status).toBe('UPLOADED');
    expect(prisma.uploadBatch.create).toHaveBeenCalledWith({
      data: {
        fileName: 'attendance.csv',
        fileType: 'csv',
        uploadedById: '00000000-0000-0000-0000-000000000001',
        status: 'UPLOADED',
        totalRows: 0,
        validRows: 0,
        errorRows: 0,
        duplicateRows: 0,
      },
    });
  });

  it('creates a DAT batch in UPLOADED status', async () => {
    vi.mocked(prisma.uploadBatch.create).mockResolvedValue({
      id: 'batch-2',
      fileName: 'attendance.dat',
      fileType: 'dat',
      uploadedById: null,
      status: 'UPLOADED',
      totalRows: 0,
      validRows: 0,
      errorRows: 0,
      duplicateRows: 0,
    });

    const batch = await service.createBatch({
      fileName: 'attendance.dat',
      fileType: 'dat',
    });

    expect(batch.status).toBe('UPLOADED');
    expect(prisma.uploadBatch.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        fileName: 'attendance.dat',
        fileType: 'dat',
        status: 'UPLOADED',
      }),
    });
  });

  it('rejects unsupported file types', async () => {
    await expect(
      service.createBatch({
        fileName: 'attendance.pdf',
        fileType: 'pdf',
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('marks an existing batch as needing mapping', async () => {
    vi.mocked(prisma.uploadBatch.findUnique).mockResolvedValue({ id: 'batch-1' });
    vi.mocked(prisma.uploadBatch.update).mockResolvedValue({
      id: 'batch-1',
      status: 'NEEDS_MAPPING',
    });

    await service.markNeedsMapping('batch-1', { totalRows: 10, validRows: 8, errorRows: 2 });

    expect(prisma.uploadBatch.update).toHaveBeenCalledWith({
      where: { id: 'batch-1' },
      data: {
        status: 'NEEDS_MAPPING',
        totalRows: 10,
        validRows: 8,
        errorRows: 2,
        completedAt: undefined,
      },
    });
  });

  it('throws when changing status for a missing batch', async () => {
    vi.mocked(prisma.uploadBatch.findUnique).mockResolvedValue(null);

    await expect(service.markProcessing('missing')).rejects.toBeInstanceOf(NotFoundError);
  });
});
