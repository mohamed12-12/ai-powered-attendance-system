import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictError, NotFoundError, ValidationError } from '../../../src/modules/shared/errors';
import { EmployeeService } from '../../../src/modules/employees/employee.service';
import { createPrismaMock } from '../test-helpers';

describe('EmployeeService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: EmployeeService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new EmployeeService(prisma);
  });

  it('creates an employee with normalized values', async () => {
    vi.mocked(prisma.employee.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.employee.create).mockResolvedValue({
      id: 'emp-1',
      fingerprintId: 'FP001',
      name: 'Mona',
      departmentId: '22222222-2222-2222-2222-222222222222',
      jobTitle: 'Officer',
      hireDate: null,
      isActive: true,
    });

    const employee = await service.createEmployee({
      name: '  Mona  ',
      fingerprintId: ' FP001 ',
      departmentId: '22222222-2222-2222-2222-222222222222',
      jobTitle: ' Officer ',
    });

    expect(employee.id).toBe('emp-1');
    expect(prisma.employee.create).toHaveBeenCalledWith({
      data: {
        name: 'Mona',
        fingerprintId: 'FP001',
        departmentId: '22222222-2222-2222-2222-222222222222',
        jobTitle: 'Officer',
        hireDate: null,
        isActive: true,
      },
    });
  });

  it('rejects duplicate fingerprint IDs', async () => {
    vi.mocked(prisma.employee.findUnique).mockResolvedValue({
      id: 'emp-1',
      fingerprintId: 'FP001',
      departmentId: null,
      name: 'Mona',
      jobTitle: null,
      hireDate: null,
      isActive: true,
    });

    await expect(
      service.createEmployee({
        name: 'Mona',
        fingerprintId: 'FP001',
      }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('updates an employee and preserves existing fingerprint when omitted', async () => {
    vi.mocked(prisma.employee.findUnique).mockResolvedValueOnce({
      id: 'emp-1',
      fingerprintId: 'FP001',
      departmentId: '22222222-2222-2222-2222-222222222222',
      name: 'Mona',
      jobTitle: 'Officer',
      hireDate: null,
      isActive: true,
    });
    vi.mocked(prisma.employee.update).mockResolvedValue({
      id: 'emp-1',
      fingerprintId: 'FP001',
      name: 'Mona Ali',
      departmentId: '22222222-2222-2222-2222-222222222222',
      jobTitle: 'Officer',
      hireDate: null,
      isActive: true,
    });

    await service.updateEmployee('emp-1', { name: 'Mona Ali' });

    expect(prisma.employee.update).toHaveBeenCalledWith({
      where: { id: 'emp-1' },
      data: { name: 'Mona Ali' },
    });
  });

  it('throws when updating a missing employee', async () => {
    vi.mocked(prisma.employee.findUnique).mockResolvedValue(null);

    await expect(service.updateEmployee('missing', { name: 'X' })).rejects.toBeInstanceOf(NotFoundError);
  });

  it('deactivates an employee', async () => {
    vi.mocked(prisma.employee.update).mockResolvedValue({
      id: 'emp-1',
      isActive: false,
    });

    await service.deactivateEmployee('emp-1');

    expect(prisma.employee.update).toHaveBeenCalledWith({
      where: { id: 'emp-1' },
      data: { isActive: false },
    });
  });

  it('rejects an invalid hire date', async () => {
    await expect(
      service.createEmployee({
        name: 'Mona',
        hireDate: 'not-a-date',
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
