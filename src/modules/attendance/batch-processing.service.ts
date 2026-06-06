import { ConflictError, NotFoundError, ValidationError } from '../shared/errors';
import type { PrismaGateway } from '../shared/prisma-gateway';
import { UploadBatchesService } from '../upload-batches/upload-batches.service';
import { AttendanceEngineService } from './attendance-engine.service';
import { AttendanceRulesService } from './attendance-rules.service';
import { DailyAttendanceWriterService } from './daily-attendance-writer.service';
import { ProcessingRunService } from './processing-run.service';
import type {
  AttendanceProcessingRequest,
  AttendanceProcessingResult,
  AttendanceSourcePunch,
} from './attendance.types';
import { toCairoDateKey } from './attendance-date.utils';

export class BatchProcessingService {
  constructor(private readonly prisma: PrismaGateway) {}

  async processBatch(input: AttendanceProcessingRequest): Promise<AttendanceProcessingResult> {
    const batchId = input.batchId.trim();
    if (!batchId) {
      throw new ValidationError('Batch ID is required.');
    }

    const processingRunService = new ProcessingRunService(this.prisma);
    const run = await processingRunService.createRun({
      batchId,
      triggeredById: input.actorUserId ?? null,
      triggerType: input.triggerType ?? 'UPLOAD',
    });

    let processingStarted = false;

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const batch = await tx.uploadBatch.findUnique({
          where: { id: batchId },
        });

        if (!batch) {
          throw new NotFoundError(`Upload batch "${batchId}" was not found.`);
        }

        if (batch.status !== 'READY_TO_PROCESS') {
          throw new ConflictError(`Upload batch "${batchId}" must be READY_TO_PROCESS before processing.`);
        }

        const uploadBatchesService = new UploadBatchesService(tx);
        const transactionRunService = new ProcessingRunService(tx);
        const rulesService = new AttendanceRulesService(tx);
        const writerService = new DailyAttendanceWriterService(tx);
        const engine = new AttendanceEngineService();

        await uploadBatchesService.markProcessing(batchId);
        await transactionRunService.markRunning(run.id);
        processingStarted = true;

        const rawPunches = await tx.rawPunch.findMany({
          where: { batchId },
          orderBy: [{ timestamp: 'asc' }, { fingerprintId: 'asc' }],
        });

        const resolvedPunches = await this.resolvePunches(tx, rawPunches as Array<{
          fingerprintId: string;
          timestamp: Date;
          punchType: number;
        }>);
        const uniqueDateKeys = Array.from(
          new Set(resolvedPunches.map((punch) => toCairoDateKey(punch.timestamp))),
        );
        const calendarContext = await rulesService.getCalendarContext(uniqueDateKeys);
        const computedRows = engine.calculateDailyAttendance(resolvedPunches, calendarContext);

        const processedDays = await writerService.writeDailyAttendance(computedRows, {
          batchId,
          processingRunId: run.id,
        });

        await transactionRunService.markCompleted(run.id);
        await uploadBatchesService.markCompleted(batchId, {
          totalRows: batch.totalRows,
          validRows: batch.validRows,
          errorRows: batch.errorRows,
          duplicateRows: batch.duplicateRows,
        });

        return {
          processingRunId: run.id,
          batchId,
          status: 'COMPLETED' as const,
          processedEmployees: new Set(computedRows.map((row) => row.employeeId)).size,
          processedDays,
        };
      });

      return result;
    } catch (error) {
      await processingRunService.markFailed(run.id).catch(() => undefined);

      if (processingStarted) {
        await this.prisma.uploadBatch.update({
          where: { id: batchId },
          data: { status: 'FAILED', completedAt: new Date() },
        }).catch(() => undefined);
      }

      await Promise.resolve(
        this.prisma.processingError.create({
        data: {
          batchId,
          processingRunId: run.id,
          errorType: 'SYSTEM_ERROR',
          message: error instanceof Error ? error.message : 'Batch processing failed.',
          rawData: null,
        },
        }),
      ).catch(() => undefined);

      throw error;
    }
  }

  private async resolvePunches(
    prisma: PrismaGateway,
    punches: Array<{ fingerprintId: string; timestamp: Date; punchType: number }>,
  ): Promise<AttendanceSourcePunch[]> {
    const mappingCache = new Map<string, string | null>();
    const resolved: AttendanceSourcePunch[] = [];

    for (const punch of punches) {
      const fingerprintId = punch.fingerprintId.trim();
      if (!fingerprintId) {
        throw new ValidationError('Encountered a punch without a fingerprint ID.');
      }

      let employeeId = mappingCache.get(fingerprintId);
      if (employeeId === undefined) {
        const mapping = await prisma.employeeFingerprintMapping.findUnique({
          where: { fingerprintId },
        });

        if (mapping) {
          employeeId = mapping.employeeId;
        } else {
          const employee = await prisma.employee.findUnique({
            where: { fingerprintId },
          });

          employeeId = employee?.id ?? null;
        }

        mappingCache.set(fingerprintId, employeeId);
      }

      if (!employeeId) {
        throw new ValidationError(`Fingerprint "${fingerprintId}" could not be resolved for processing.`);
      }

      resolved.push({
        employeeId,
        fingerprintId,
        timestamp: punch.timestamp,
        punchType: punch.punchType as 0 | 1,
      });
    }

    return resolved;
  }
}
