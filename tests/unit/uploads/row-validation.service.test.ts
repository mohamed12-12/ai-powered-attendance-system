import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RowValidationService } from '../../../src/modules/uploads/row-validation.service';
import { createPrismaMock } from '../test-helpers';

describe('RowValidationService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: RowValidationService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new RowValidationService(prisma);
  });

  it('resolves employee_id to fingerprint_id and device codes to device IDs', async () => {
    vi.mocked(prisma.employee.findUnique).mockResolvedValueOnce({
      id: '22222222-2222-2222-2222-222222222222',
      fingerprintId: 'FP001',
    });
    vi.mocked(prisma.device.findUnique).mockResolvedValueOnce({
      id: '11111111-1111-1111-1111-111111111111',
      deviceCode: 'DEV-1',
    });

    const result = await service.validateRows([
      {
        rowNumber: 2,
        values: {
          employee_id: '22222222-2222-2222-2222-222222222222',
          fingerprint_id: null,
          timestamp: '2026-06-07T09:00:00.000Z',
          device_id: 'DEV-1',
          punch_type: '0',
          verify_type: '1',
          reserved: null,
        },
      },
    ]);

    expect(result.rowErrors).toHaveLength(0);
    expect(result.validRows).toHaveLength(1);
    expect(result.validRows[0]?.fingerprintId).toBe('FP001');
    expect(result.validRows[0]?.deviceId).toBe('11111111-1111-1111-1111-111111111111');
  });

  it('rejects malformed punch types and timestamps', async () => {
    const result = await service.validateRows([
      {
        rowNumber: 2,
        values: {
          fingerprint_id: 'FP001',
          employee_id: null,
          timestamp: 'bad-date',
          device_id: null,
          punch_type: '9',
          verify_type: null,
          reserved: null,
        },
      },
    ]);

    expect(result.validRows).toHaveLength(0);
    expect(result.rowErrors[0]?.errorType).toBe('INVALID_TIMESTAMP');
  });

  it('treats naive timestamps as Africa/Cairo local time', async () => {
    const result = await service.validateRows([
      {
        rowNumber: 2,
        values: {
          fingerprint_id: 'FP001',
          employee_id: null,
          timestamp: '2026-06-07 09:00:00',
          device_id: null,
          punch_type: '0',
          verify_type: null,
          reserved: null,
        },
      },
    ]);

    expect(result.validRows).toHaveLength(1);
    expect(result.validRows[0]?.timestamp.toISOString()).toBe('2026-06-07T06:00:00.000Z');
  });

  it('resolves numeric device codes without treating them as UUIDs', async () => {
    vi.mocked(prisma.employee.findUnique).mockResolvedValueOnce({
      id: '22222222-2222-2222-2222-222222222222',
      fingerprintId: 'FP001',
    });
    vi.mocked(prisma.device.findUnique).mockResolvedValueOnce({
      id: '11111111-1111-1111-1111-111111111111',
      deviceCode: '1',
    });

    const result = await service.validateRows([
      {
        rowNumber: 2,
        values: {
          fingerprint_id: 'FP001',
          employee_id: null,
          timestamp: '2026-06-07T09:00:00.000Z',
          device_id: '1',
          punch_type: '0',
          verify_type: '1',
          reserved: null,
        },
      },
    ]);

    expect(result.rowErrors).toHaveLength(0);
    expect(result.validRows[0]?.deviceId).toBe('11111111-1111-1111-1111-111111111111');
  });

  it('preserves timestamps that already include timezone information', async () => {
    const result = await service.validateRows([
      {
        rowNumber: 2,
        values: {
          fingerprint_id: 'FP001',
          employee_id: null,
          timestamp: '2026-06-07T09:00:00+02:00',
          device_id: null,
          punch_type: '0',
          verify_type: null,
          reserved: null,
        },
      },
    ]);

    expect(result.validRows).toHaveLength(1);
    expect(result.validRows[0]?.timestamp.toISOString()).toBe('2026-06-07T07:00:00.000Z');
  });
});
