import { ConflictError, NotFoundError, ValidationError } from '../shared/errors';
import type { PrismaGateway } from '../shared/prisma-gateway';
import type { CreateEmployeeInput, EmployeeRecord, UpdateEmployeeInput } from './employee.types';

const normalizeText = (value?: string | null): string | null => {
  if (value === undefined || value === null) {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const normalizeDate = (value?: string | Date | null): Date | null => {
  if (value === undefined || value === null) {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new ValidationError('Invalid hire date.');
  }

  return date;
};

export class EmployeeService {
  constructor(private readonly prisma: PrismaGateway) {}

  async createEmployee(input: CreateEmployeeInput): Promise<EmployeeRecord> {
    const name = normalizeText(input.name);
    if (!name) {
      throw new ValidationError('Employee name is required.');
    }

    const fingerprintId = normalizeText(input.fingerprintId);
    if (fingerprintId) {
      const existing = await this.prisma.employee.findUnique({
        where: { fingerprintId },
      });

      if (existing) {
        throw new ConflictError(`Fingerprint ID "${fingerprintId}" is already assigned.`);
      }
    }

    return this.prisma.employee.create({
      data: {
        name,
        fingerprintId,
        departmentId: normalizeText(input.departmentId),
        jobTitle: normalizeText(input.jobTitle),
        hireDate: normalizeDate(input.hireDate),
        isActive: input.isActive ?? true,
      },
    });
  }

  async updateEmployee(id: string, input: UpdateEmployeeInput): Promise<EmployeeRecord> {
    const current = await this.prisma.employee.findUnique({
      where: { id },
    });

    if (!current) {
      throw new NotFoundError(`Employee "${id}" was not found.`);
    }

    const nextFingerprintId = normalizeText(input.fingerprintId);
    if (nextFingerprintId && nextFingerprintId !== current.fingerprintId) {
      const existing = await this.prisma.employee.findUnique({
        where: { fingerprintId: nextFingerprintId },
      });

      if (existing) {
        throw new ConflictError(`Fingerprint ID "${nextFingerprintId}" is already assigned.`);
      }
    }

    const data: Record<string, unknown> = {};

    if (input.name !== undefined) {
      const name = normalizeText(input.name);
      if (!name) {
        throw new ValidationError('Employee name cannot be empty.');
      }

      data.name = name;
    }

    if (input.fingerprintId !== undefined) {
      data.fingerprintId = nextFingerprintId;
    }

    if (input.departmentId !== undefined) {
      data.departmentId = normalizeText(input.departmentId);
    }

    if (input.jobTitle !== undefined) {
      data.jobTitle = normalizeText(input.jobTitle);
    }

    if (input.hireDate !== undefined) {
      data.hireDate = normalizeDate(input.hireDate);
    }

    if (input.isActive !== undefined) {
      data.isActive = input.isActive;
    }

    if (Object.keys(data).length === 0) {
      return current;
    }

    return this.prisma.employee.update({
      where: { id },
      data,
    });
  }

  async activateEmployee(id: string): Promise<EmployeeRecord> {
    return this.prisma.employee.update({
      where: { id },
      data: { isActive: true },
    });
  }

  async deactivateEmployee(id: string): Promise<EmployeeRecord> {
    return this.prisma.employee.update({
      where: { id },
      data: { isActive: false },
    });
  }

  async getEmployeeById(id: string): Promise<EmployeeRecord | null> {
    return this.prisma.employee.findUnique({
      where: { id },
    });
  }

  async getEmployeeByFingerprintId(fingerprintId: string): Promise<EmployeeRecord | null> {
    const normalized = normalizeText(fingerprintId);
    if (!normalized) {
      throw new ValidationError('Fingerprint ID is required.');
    }

    return this.prisma.employee.findUnique({
      where: { fingerprintId: normalized },
    });
  }

  async listEmployees(): Promise<EmployeeRecord[]> {
    return this.prisma.employee.findMany({
      orderBy: [{ name: 'asc' }],
    });
  }
}
