import { ConflictError, NotFoundError, ValidationError } from '../shared/errors';
import type { PrismaGateway } from '../shared/prisma-gateway';
import { EmployeeService } from '../employees/employee.service';
import { UploadBatchesService } from '../upload-batches/upload-batches.service';
import type {
  CreateEmployeeAndMapFingerprintInput,
  IgnoreUnknownFingerprintInput,
  MapUnknownFingerprintToEmployeeInput,
  UnknownFingerprintSummary,
  UnknownFingerprintWorkflowResult,
} from './unknown-fingerprints.types';

type UnknownFingerprintState = 'UNRESOLVED' | 'MAPPED' | 'IGNORED';

const normalizeText = (value?: string | null): string | null => {
  if (value === undefined || value === null) {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const toJson = (value: unknown): Record<string, unknown> | null => {
  if (value === undefined || value === null) {
    return null;
  }

  return JSON.parse(JSON.stringify(value)) as Record<string, unknown>;
};

export class UnknownFingerprintService {
  constructor(private readonly prisma: PrismaGateway) {}

  async listUnresolvedByBatch(batchId: string): Promise<UnknownFingerprintSummary[]> {
    await this.ensureBatchExists(batchId);

    const punches = await this.prisma.rawPunch.findMany({
      where: { batchId },
      orderBy: [{ timestamp: 'asc' }, { fingerprintId: 'asc' }],
    });

    const punchCounts = new Map<string, number>();
    for (const punch of punches as Array<{ fingerprintId: string }>) {
      punchCounts.set(punch.fingerprintId, (punchCounts.get(punch.fingerprintId) ?? 0) + 1);
    }

    const fingerprints = Array.from(punchCounts.keys());
    if (fingerprints.length === 0) {
      return [];
    }

    const unresolved = (await this.prisma.unknownFingerprint.findMany({
      where: {
        fingerprintId: { in: fingerprints },
        status: 'UNRESOLVED',
      },
      orderBy: [{ firstSeenAt: 'asc' }, { fingerprintId: 'asc' }],
    })) as Array<{
      fingerprintId: string;
      firstSeenAt: Date;
      lastSeenAt: Date;
      resolvedAt: Date | null;
      mappedEmployeeId: string | null;
      status: UnknownFingerprintState;
    }>;

    return unresolved.map((entry) => ({
      fingerprintId: entry.fingerprintId,
      firstSeenAt: entry.firstSeenAt,
      lastSeenAt: entry.lastSeenAt,
      resolvedAt: entry.resolvedAt,
      mappedEmployeeId: entry.mappedEmployeeId,
      status: entry.status,
      batchPunchCount: punchCounts.get(entry.fingerprintId) ?? 0,
    }));
  }

  async mapToExistingEmployee(
    input: MapUnknownFingerprintToEmployeeInput,
  ): Promise<UnknownFingerprintWorkflowResult> {
    const batchId = normalizeText(input.batchId);
    const fingerprintId = normalizeText(input.fingerprintId);
    const employeeId = normalizeText(input.employeeId);
    const actorUserId = normalizeText(input.actorUserId);

    if (!batchId) {
      throw new ValidationError('Batch ID is required.');
    }

    if (!fingerprintId) {
      throw new ValidationError('Fingerprint ID is required.');
    }

    if (!employeeId) {
      throw new ValidationError('Employee ID is required.');
    }

    return this.runInTransaction(async (tx) => {
      const uploadBatchesService = new UploadBatchesService(tx);
      const employeeService = new EmployeeService(tx);
      const batch = await this.ensureBatchExists(batchId, tx);
      const employee = await tx.employee.findUnique({
        where: { id: employeeId },
      });

      if (!employee) {
        throw new NotFoundError(`Employee "${employeeId}" was not found.`);
      }

      const unknown = await this.getUnknownFingerprintOrThrow(fingerprintId, tx);
      this.ensureResolvableState(unknown.status, fingerprintId);

      const conflictingMapping = (await tx.employeeFingerprintMapping.findUnique({
        where: { fingerprintId },
      })) as
        | {
            id: string;
            employeeId: string;
            fingerprintId: string;
            unknownFingerprintId: string | null;
            mappedById: string | null;
            mappedAt: Date;
          }
        | null;

      if (conflictingMapping && conflictingMapping.employeeId !== employeeId) {
        throw new ConflictError(`Fingerprint ID "${fingerprintId}" is already mapped to another employee.`);
      }

      const employeeBefore = toJson(employee);
      const unknownBefore = toJson(unknown);

      const updatedEmployee = await employeeService.updateEmployee(employeeId, {
        fingerprintId,
      });

      const mapping = (await tx.employeeFingerprintMapping.upsert?.({
        where: { employeeId },
        create: {
          employeeId,
          fingerprintId,
          unknownFingerprintId: unknown.id,
          mappedById: actorUserId,
          mappedAt: new Date(),
        },
        update: {
          fingerprintId,
          unknownFingerprintId: unknown.id,
          mappedById: actorUserId,
          mappedAt: new Date(),
        },
      })) as
        | {
            id: string;
            employeeId: string;
            fingerprintId: string;
            unknownFingerprintId: string | null;
            mappedById: string | null;
            mappedAt: Date;
          }
        | undefined;

      if (!mapping) {
        throw new ValidationError('Employee fingerprint mapping is not available.');
      }

      const resolvedAt = new Date();
      await tx.unknownFingerprint.update({
        where: { fingerprintId },
        data: {
          status: 'MAPPED',
          mappedEmployeeId: employeeId,
          resolvedAt,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: actorUserId ?? null,
          action: 'UNKNOWN_FINGERPRINT_MAPPED_TO_EXISTING_EMPLOYEE',
          entityType: 'UnknownFingerprint',
          entityId: unknown.id,
          beforeData: unknownBefore,
          afterData: {
            fingerprintId,
            employeeId,
            unknownFingerprintId: unknown.id,
            mappingId: mapping.id,
            mappedAt: mapping.mappedAt,
            resolvedAt,
          },
          metadata: {
            batchId,
            employeeBefore,
            employeeAfter: toJson(updatedEmployee),
          },
        },
      });

      const batchStatus = await this.refreshBatchStatus(batchId, tx, uploadBatchesService);

      return {
        batchId,
        fingerprintId,
        status: 'MAPPED',
        batchStatus,
      };
    });
  }

  async createEmployeeAndMapFingerprint(
    input: CreateEmployeeAndMapFingerprintInput,
  ): Promise<UnknownFingerprintWorkflowResult> {
    const batchId = normalizeText(input.batchId);
    const fingerprintId = normalizeText(input.fingerprintId);
    const name = normalizeText(input.name);
    const actorUserId = normalizeText(input.actorUserId);

    if (!batchId) {
      throw new ValidationError('Batch ID is required.');
    }

    if (!fingerprintId) {
      throw new ValidationError('Fingerprint ID is required.');
    }

    if (!name) {
      throw new ValidationError('Employee name is required.');
    }

    return this.runInTransaction(async (tx) => {
      const uploadBatchesService = new UploadBatchesService(tx);
      const employeeService = new EmployeeService(tx);
      const batch = await this.ensureBatchExists(batchId, tx);
      const unknown = await this.getUnknownFingerprintOrThrow(fingerprintId, tx);
      this.ensureResolvableState(unknown.status, fingerprintId);

      const employee = await employeeService.createEmployee({
        name,
        fingerprintId,
        departmentId: input.departmentId ?? null,
        jobTitle: input.jobTitle ?? null,
        hireDate: input.hireDate ?? null,
        isActive: input.isActive ?? true,
      });

      const mapping = (await tx.employeeFingerprintMapping.upsert?.({
        where: { employeeId: employee.id },
        create: {
          employeeId: employee.id,
          fingerprintId,
          unknownFingerprintId: unknown.id,
          mappedById: actorUserId,
          mappedAt: new Date(),
        },
        update: {
          fingerprintId,
          unknownFingerprintId: unknown.id,
          mappedById: actorUserId,
          mappedAt: new Date(),
        },
      })) as
        | {
            id: string;
            employeeId: string;
            fingerprintId: string;
            unknownFingerprintId: string | null;
            mappedById: string | null;
            mappedAt: Date;
          }
        | undefined;

      if (!mapping) {
        throw new ValidationError('Employee fingerprint mapping is not available.');
      }

      const resolvedAt = new Date();
      await tx.unknownFingerprint.update({
        where: { fingerprintId },
        data: {
          status: 'MAPPED',
          mappedEmployeeId: employee.id,
          resolvedAt,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: actorUserId ?? null,
          action: 'UNKNOWN_FINGERPRINT_MAPPED_BY_NEW_EMPLOYEE',
          entityType: 'UnknownFingerprint',
          entityId: unknown.id,
          beforeData: toJson(unknown),
          afterData: {
            fingerprintId,
            employeeId: employee.id,
            unknownFingerprintId: unknown.id,
            mappingId: mapping.id,
            mappedAt: mapping.mappedAt,
            resolvedAt,
          },
          metadata: {
            batchId,
            employeeAfter: toJson(employee),
          },
        },
      });

      const batchStatus = await this.refreshBatchStatus(batchId, tx, uploadBatchesService);

      return {
        batchId,
        fingerprintId,
        status: 'MAPPED',
        batchStatus,
      };
    });
  }

  async ignoreUnknownFingerprint(
    input: IgnoreUnknownFingerprintInput,
  ): Promise<UnknownFingerprintWorkflowResult> {
    const batchId = normalizeText(input.batchId);
    const fingerprintId = normalizeText(input.fingerprintId);
    const actorUserId = normalizeText(input.actorUserId);

    if (!batchId) {
      throw new ValidationError('Batch ID is required.');
    }

    if (!fingerprintId) {
      throw new ValidationError('Fingerprint ID is required.');
    }

    return this.runInTransaction(async (tx) => {
      const uploadBatchesService = new UploadBatchesService(tx);
      const batch = await this.ensureBatchExists(batchId, tx);
      const unknown = await this.getUnknownFingerprintOrThrow(fingerprintId, tx);

      if (unknown.status === 'MAPPED') {
        throw new ConflictError(`Fingerprint ID "${fingerprintId}" is already mapped.`);
      }

      if (unknown.status === 'IGNORED') {
        const batchStatus = await this.refreshBatchStatus(batchId, tx, uploadBatchesService);
        return {
          batchId,
          fingerprintId,
          status: 'IGNORED',
          batchStatus,
        };
      }

      const before = toJson(unknown);
      const resolvedAt = new Date();

      await tx.unknownFingerprint.update({
        where: { fingerprintId },
        data: {
          status: 'IGNORED',
          resolvedAt,
          mappedEmployeeId: null,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: actorUserId ?? null,
          action: 'UNKNOWN_FINGERPRINT_IGNORED',
          entityType: 'UnknownFingerprint',
          entityId: unknown.id,
          beforeData: before,
          afterData: {
            fingerprintId,
            status: 'IGNORED',
            resolvedAt,
          },
          metadata: {
            batchId,
          },
        },
      });

      const batchStatus = await this.refreshBatchStatus(batchId, tx, uploadBatchesService);

      return {
        batchId,
        fingerprintId,
        status: 'IGNORED',
        batchStatus,
      };
    });
  }

  private async refreshBatchStatus(
    batchId: string,
    prisma: PrismaGateway = this.prisma,
    uploadBatchesService = new UploadBatchesService(prisma),
    currentStatus?: UnknownFingerprintWorkflowResult['batchStatus'],
  ): Promise<UnknownFingerprintWorkflowResult['batchStatus']> {
    const batch = await this.ensureBatchExists(batchId, prisma);
    const status = currentStatus ?? batch.status;

    if (status === 'FAILED' || status === 'COMPLETED' || status === 'PROCESSING') {
      return status;
    }

    const punches = await prisma.rawPunch.findMany({
      where: { batchId },
      orderBy: [{ timestamp: 'asc' }, { fingerprintId: 'asc' }],
    });

    const fingerprintIds = Array.from(
      new Set((punches as Array<{ fingerprintId: string }>).map((punch) => punch.fingerprintId)),
    );

    if (fingerprintIds.length === 0) {
      await uploadBatchesService.markReadyToProcess(batchId, {
        totalRows: batch.totalRows,
        validRows: batch.validRows,
        errorRows: batch.errorRows,
        duplicateRows: batch.duplicateRows,
      });
      return 'READY_TO_PROCESS';
    }

    const unresolved = await prisma.unknownFingerprint.findMany({
      where: {
        fingerprintId: { in: fingerprintIds },
        status: 'UNRESOLVED',
      },
    });

    const nextStatus: UnknownFingerprintWorkflowResult['batchStatus'] =
      unresolved.length > 0 ? 'NEEDS_MAPPING' : 'READY_TO_PROCESS';

    await uploadBatchesService.setStatus(batchId, nextStatus, {
      totalRows: batch.totalRows,
      validRows: batch.validRows,
      errorRows: batch.errorRows,
      duplicateRows: batch.duplicateRows,
    });

    return nextStatus;
  }

  private async ensureBatchExists(batchId: string, prisma: PrismaGateway = this.prisma): Promise<{
    id: string;
    status: UnknownFingerprintWorkflowResult['batchStatus'];
    totalRows: number;
    validRows: number;
    errorRows: number;
    duplicateRows: number;
  }> {
    const batch = (await prisma.uploadBatch.findUnique({
      where: { id: batchId },
    })) as
      | {
          id: string;
          status: UnknownFingerprintWorkflowResult['batchStatus'];
          totalRows: number;
          validRows: number;
          errorRows: number;
          duplicateRows: number;
        }
      | null;

    if (!batch) {
      throw new NotFoundError(`Upload batch "${batchId}" was not found.`);
    }

    return batch;
  }

  private async getUnknownFingerprintOrThrow(
    fingerprintId: string,
    prisma: PrismaGateway = this.prisma,
  ): Promise<{
    id: string;
    fingerprintId: string;
    firstSeenAt: Date;
    lastSeenAt: Date;
    status: UnknownFingerprintState;
    mappedEmployeeId: string | null;
    resolvedAt: Date | null;
  }> {
    const unknown = (await prisma.unknownFingerprint.findUnique({
      where: { fingerprintId },
    })) as
      | {
          id: string;
          fingerprintId: string;
          firstSeenAt: Date;
          lastSeenAt: Date;
          status: UnknownFingerprintState;
          mappedEmployeeId: string | null;
          resolvedAt: Date | null;
        }
      | null;

    if (!unknown) {
      throw new NotFoundError(`Unknown fingerprint "${fingerprintId}" was not found.`);
    }

    return unknown;
  }

  private ensureResolvableState(status: UnknownFingerprintState, fingerprintId: string): void {
    if (status === 'IGNORED') {
      throw new ConflictError(`Fingerprint ID "${fingerprintId}" has already been ignored.`);
    }

    if (status === 'MAPPED') {
      throw new ConflictError(`Fingerprint ID "${fingerprintId}" has already been mapped.`);
    }
  }

  private runInTransaction<T>(work: (prisma: PrismaGateway) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((tx) => work(tx));
  }
}
