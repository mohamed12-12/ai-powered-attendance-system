import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictError, NotFoundError } from '../../../src/modules/shared/errors';
import { UnknownFingerprintService } from '../../../src/modules/unknown-fingerprints/unknown-fingerprint.service';
import { createPrismaMock } from '../test-helpers';

describe('UnknownFingerprintService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: UnknownFingerprintService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new UnknownFingerprintService(prisma);
  });

  it('lists unresolved fingerprints for a batch', async () => {
    vi.mocked(prisma.uploadBatch.findUnique).mockResolvedValue({
      id: 'batch-1',
      status: 'NEEDS_MAPPING',
      totalRows: 3,
      validRows: 2,
      errorRows: 0,
      duplicateRows: 1,
    });
    vi.mocked(prisma.rawPunch.findMany).mockResolvedValue([
      { fingerprintId: 'FP001' },
      { fingerprintId: 'FP001' },
      { fingerprintId: 'FP002' },
    ]);
    vi.mocked(prisma.unknownFingerprint.findMany).mockResolvedValue([
      {
        fingerprintId: 'FP001',
        firstSeenAt: new Date('2026-06-04T06:00:00.000Z'),
        lastSeenAt: new Date('2026-06-04T06:30:00.000Z'),
        resolvedAt: null,
        mappedEmployeeId: null,
        status: 'UNRESOLVED',
      },
      {
        fingerprintId: 'FP002',
        firstSeenAt: new Date('2026-06-04T07:00:00.000Z'),
        lastSeenAt: new Date('2026-06-04T07:10:00.000Z'),
        resolvedAt: null,
        mappedEmployeeId: null,
        status: 'UNRESOLVED',
      },
    ]);

    const unresolved = await service.listUnresolvedByBatch('batch-1');

    expect(unresolved).toHaveLength(2);
    expect(unresolved[0]).toMatchObject({
      fingerprintId: 'FP001',
      batchPunchCount: 2,
      status: 'UNRESOLVED',
    });
    expect(unresolved[1]).toMatchObject({
      fingerprintId: 'FP002',
      batchPunchCount: 1,
      status: 'UNRESOLVED',
    });
  });

  it('maps an unknown fingerprint to an existing employee and marks the batch ready', async () => {
    const batch = {
      id: 'batch-1',
      status: 'NEEDS_MAPPING',
      totalRows: 1,
      validRows: 1,
      errorRows: 0,
      duplicateRows: 0,
    };

    vi.mocked(prisma.uploadBatch.findUnique).mockResolvedValue(batch);
    vi.mocked(prisma.employee.findUnique)
      .mockResolvedValueOnce({
        id: 'emp-1',
        fingerprintId: null,
        name: 'Mona',
        departmentId: null,
        jobTitle: null,
        hireDate: null,
        isActive: true,
      })
      .mockResolvedValueOnce({
        id: 'emp-1',
        fingerprintId: null,
        name: 'Mona',
        departmentId: null,
        jobTitle: null,
        hireDate: null,
        isActive: true,
      })
      .mockResolvedValueOnce(null);
    vi.mocked(prisma.employee.update).mockResolvedValue({
      id: 'emp-1',
      fingerprintId: 'FP999',
      name: 'Mona',
      departmentId: null,
      jobTitle: null,
      hireDate: null,
      isActive: true,
    });
    vi.mocked(prisma.employeeFingerprintMapping.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.employeeFingerprintMapping.upsert).mockResolvedValue({
      id: 'map-1',
      employeeId: 'emp-1',
      fingerprintId: 'FP999',
      unknownFingerprintId: 'uf-1',
      mappedById: 'user-1',
      mappedAt: new Date('2026-06-04T08:00:00.000Z'),
    });
    vi.mocked(prisma.unknownFingerprint.findUnique).mockResolvedValue({
      id: 'uf-1',
      fingerprintId: 'FP999',
      firstSeenAt: new Date('2026-06-04T06:00:00.000Z'),
      lastSeenAt: new Date('2026-06-04T06:30:00.000Z'),
      status: 'UNRESOLVED',
      mappedEmployeeId: null,
      resolvedAt: null,
    });
    vi.mocked(prisma.unknownFingerprint.update).mockResolvedValue({
      id: 'uf-1',
      fingerprintId: 'FP999',
    });
    vi.mocked(prisma.rawPunch.findMany).mockResolvedValue([
      { fingerprintId: 'FP999' },
    ]);
    vi.mocked(prisma.unknownFingerprint.findMany).mockResolvedValue([]);
    vi.mocked(prisma.uploadBatch.update).mockResolvedValue({
      ...batch,
      status: 'READY_TO_PROCESS',
    });

    const result = await service.mapToExistingEmployee({
      batchId: 'batch-1',
      fingerprintId: 'FP999',
      employeeId: 'emp-1',
      actorUserId: 'user-1',
    });

    expect(result.status).toBe('MAPPED');
    expect(result.batchStatus).toBe('READY_TO_PROCESS');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.employee.update).toHaveBeenCalledWith({
      where: { id: 'emp-1' },
      data: { fingerprintId: 'FP999' },
    });
    expect(prisma.employeeFingerprintMapping.upsert).toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalled();
    expect(prisma.uploadBatch.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'batch-1' },
        data: expect.objectContaining({ status: 'READY_TO_PROCESS' }),
      }),
    );
  });

  it('creates a new employee, maps the fingerprint, and keeps the batch ready', async () => {
    const batch = {
      id: 'batch-2',
      status: 'NEEDS_MAPPING',
      totalRows: 1,
      validRows: 1,
      errorRows: 0,
      duplicateRows: 0,
    };

    vi.mocked(prisma.uploadBatch.findUnique).mockResolvedValue(batch);
    vi.mocked(prisma.unknownFingerprint.findUnique).mockResolvedValue({
      id: 'uf-2',
      fingerprintId: 'FP888',
      firstSeenAt: new Date('2026-06-04T09:00:00.000Z'),
      lastSeenAt: new Date('2026-06-04T09:10:00.000Z'),
      status: 'UNRESOLVED',
      mappedEmployeeId: null,
      resolvedAt: null,
    });
    vi.mocked(prisma.employee.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.employee.create).mockResolvedValue({
      id: 'emp-2',
      fingerprintId: 'FP888',
      name: 'Nadia',
      departmentId: null,
      jobTitle: 'Officer',
      hireDate: null,
      isActive: true,
    });
    vi.mocked(prisma.employeeFingerprintMapping.upsert).mockResolvedValue({
      id: 'map-2',
      employeeId: 'emp-2',
      fingerprintId: 'FP888',
      unknownFingerprintId: 'uf-2',
      mappedById: 'user-9',
      mappedAt: new Date('2026-06-04T09:15:00.000Z'),
    });
    vi.mocked(prisma.unknownFingerprint.update).mockResolvedValue({
      id: 'uf-2',
      fingerprintId: 'FP888',
    });
    vi.mocked(prisma.rawPunch.findMany).mockResolvedValue([{ fingerprintId: 'FP888' }]);
    vi.mocked(prisma.unknownFingerprint.findMany).mockResolvedValue([]);
    vi.mocked(prisma.uploadBatch.update).mockResolvedValue({
      ...batch,
      status: 'READY_TO_PROCESS',
    });

    const result = await service.createEmployeeAndMapFingerprint({
      batchId: 'batch-2',
      fingerprintId: 'FP888',
      name: 'Nadia',
      jobTitle: 'Officer',
      actorUserId: 'user-9',
    });

    expect(result.status).toBe('MAPPED');
    expect(result.batchStatus).toBe('READY_TO_PROCESS');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.employee.create).toHaveBeenCalledWith({
      data: {
        name: 'Nadia',
        fingerprintId: 'FP888',
        departmentId: null,
        jobTitle: 'Officer',
        hireDate: null,
        isActive: true,
      },
    });
    expect(prisma.auditLog.create).toHaveBeenCalled();
  });

  it('ignores an unknown fingerprint without blocking other unresolved fingerprints', async () => {
    const batch = {
      id: 'batch-3',
      status: 'NEEDS_MAPPING',
      totalRows: 2,
      validRows: 2,
      errorRows: 0,
      duplicateRows: 0,
    };

    vi.mocked(prisma.uploadBatch.findUnique).mockResolvedValue(batch);
    vi.mocked(prisma.unknownFingerprint.findUnique).mockResolvedValue({
      id: 'uf-3',
      fingerprintId: 'FP001',
      firstSeenAt: new Date('2026-06-04T10:00:00.000Z'),
      lastSeenAt: new Date('2026-06-04T10:30:00.000Z'),
      status: 'UNRESOLVED',
      mappedEmployeeId: null,
      resolvedAt: null,
    });
    vi.mocked(prisma.unknownFingerprint.update).mockResolvedValue({
      id: 'uf-3',
      fingerprintId: 'FP001',
    });
    vi.mocked(prisma.rawPunch.findMany).mockResolvedValue([{ fingerprintId: 'FP001' }, { fingerprintId: 'FP002' }]);
    vi.mocked(prisma.unknownFingerprint.findMany).mockResolvedValue([
      {
        fingerprintId: 'FP002',
        firstSeenAt: new Date('2026-06-04T11:00:00.000Z'),
        lastSeenAt: new Date('2026-06-04T11:10:00.000Z'),
        resolvedAt: null,
        mappedEmployeeId: null,
        status: 'UNRESOLVED',
      },
    ]);
    vi.mocked(prisma.uploadBatch.update).mockResolvedValue({
      ...batch,
      status: 'NEEDS_MAPPING',
    });

    const result = await service.ignoreUnknownFingerprint({
      batchId: 'batch-3',
      fingerprintId: 'FP001',
      actorUserId: 'user-2',
    });

    expect(result.status).toBe('IGNORED');
    expect(result.batchStatus).toBe('NEEDS_MAPPING');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.auditLog.create).toHaveBeenCalled();
    expect(prisma.uploadBatch.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'batch-3' },
        data: expect.objectContaining({ status: 'NEEDS_MAPPING' }),
      }),
    );
  });

  it('throws when mapping to a missing employee', async () => {
    vi.mocked(prisma.uploadBatch.findUnique).mockResolvedValue({
      id: 'batch-4',
      status: 'NEEDS_MAPPING',
      totalRows: 1,
      validRows: 1,
      errorRows: 0,
      duplicateRows: 0,
    });
    vi.mocked(prisma.employee.findUnique).mockResolvedValue(null);

    await expect(
      service.mapToExistingEmployee({
        batchId: 'batch-4',
        fingerprintId: 'FP404',
        employeeId: 'missing',
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('throws when mapping a fingerprint that already belongs to another employee', async () => {
    vi.mocked(prisma.uploadBatch.findUnique).mockResolvedValue({
      id: 'batch-5',
      status: 'NEEDS_MAPPING',
      totalRows: 1,
      validRows: 1,
      errorRows: 0,
      duplicateRows: 0,
    });
    vi.mocked(prisma.employee.findUnique)
      .mockResolvedValueOnce({
        id: 'emp-1',
        fingerprintId: null,
        name: 'Mona',
        departmentId: null,
        jobTitle: null,
        hireDate: null,
        isActive: true,
      })
      .mockResolvedValueOnce({
        id: 'emp-1',
        fingerprintId: null,
        name: 'Mona',
        departmentId: null,
        jobTitle: null,
        hireDate: null,
        isActive: true,
      })
      .mockResolvedValueOnce(null);
    vi.mocked(prisma.employeeFingerprintMapping.findUnique).mockResolvedValue({
      id: 'map-9',
      employeeId: 'emp-9',
      fingerprintId: 'FP404',
      unknownFingerprintId: 'uf-9',
      mappedById: null,
      mappedAt: new Date('2026-06-04T12:00:00.000Z'),
    });
    vi.mocked(prisma.unknownFingerprint.findUnique).mockResolvedValue({
      id: 'uf-9',
      fingerprintId: 'FP404',
      firstSeenAt: new Date('2026-06-04T12:00:00.000Z'),
      lastSeenAt: new Date('2026-06-04T12:10:00.000Z'),
      status: 'UNRESOLVED',
      mappedEmployeeId: null,
      resolvedAt: null,
    });

    await expect(
      service.mapToExistingEmployee({
        batchId: 'batch-5',
        fingerprintId: 'FP404',
        employeeId: 'emp-1',
      }),
    ).rejects.toBeInstanceOf(ConflictError);
  });
});
