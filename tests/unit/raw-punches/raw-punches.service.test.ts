import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ValidationError } from '../../../src/modules/shared/errors';
import { RawPunchesService, createSourceHash } from '../../../src/modules/raw-punches/raw-punches.service';
import { createPrismaMock } from '../test-helpers';

describe('RawPunchesService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: RawPunchesService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new RawPunchesService(prisma);
  });

  it('ingests valid punches and flags unknown fingerprints', async () => {
    vi.mocked(prisma.uploadBatch.findUnique).mockResolvedValue({ id: 'batch-1' });
    vi.mocked(prisma.rawPunch.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.rawPunch.create).mockResolvedValue({
      id: 'raw-1',
    });
    vi.mocked(prisma.employee.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.unknownFingerprint.upsert).mockResolvedValue({
      id: 'uf-1',
      fingerprintId: 'FP999',
      status: 'UNRESOLVED',
    });

    const result = await service.ingestRawPunches('batch-1', [
      {
        fingerprintId: ' FP999 ',
        timestamp: '2026-06-07T09:00:00.000Z',
        punchType: 0,
        deviceId: '11111111-1111-1111-1111-111111111111',
        rawData: { row: 1 },
      },
    ]);

    expect(result.inserted).toBe(1);
    expect(result.unknownFingerprints).toEqual(['FP999']);
    expect(prisma.rawPunch.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        batchId: 'batch-1',
        fingerprintId: 'FP999',
        punchType: 0,
        deviceId: '11111111-1111-1111-1111-111111111111',
        isDuplicate: false,
      }),
    });
  });

  it('skips duplicate punches by source hash', async () => {
    vi.mocked(prisma.uploadBatch.findUnique).mockResolvedValue({ id: 'batch-1' });
    vi.mocked(prisma.rawPunch.findUnique).mockResolvedValue({
      id: 'raw-existing',
    });

    const result = await service.ingestRawPunches('batch-1', [
      {
        fingerprintId: 'FP001',
        timestamp: '2026-06-07T09:00:00.000Z',
        punchType: 0,
      },
    ]);

    expect(result.duplicates).toBe(1);
    expect(prisma.rawPunch.create).not.toHaveBeenCalled();
  });

  it('returns validation errors for malformed rows', async () => {
    vi.mocked(prisma.uploadBatch.findUnique).mockResolvedValue({ id: 'batch-1' });

    const result = await service.ingestRawPunches('batch-1', [
      {
        fingerprintId: 'FP001',
        timestamp: 'bad-date',
        punchType: 9,
      },
    ]);

    expect(result.errorRows).toBe(1);
    expect(result.validationErrors[0]?.errorType).toBe('INVALID_TIMESTAMP');
  });

  it('throws when the batch does not exist', async () => {
    vi.mocked(prisma.uploadBatch.findUnique).mockResolvedValue(null);

    await expect(
      service.ingestRawPunches('missing', [
        {
          fingerprintId: 'FP001',
          timestamp: new Date(),
          punchType: 0,
        },
      ]),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('builds a stable hash for identical punch payloads', () => {
    const timestamp = new Date('2026-06-07T09:00:00.000Z');
    expect(
      createSourceHash({
        fingerprintId: 'FP001',
        timestamp,
        punchType: 0,
        deviceId: '11111111-1111-1111-1111-111111111111',
      }),
    ).toBe(
      createSourceHash({
        fingerprintId: 'FP001',
        timestamp,
        punchType: 0,
        deviceId: '11111111-1111-1111-1111-111111111111',
      }),
    );
  });
});
