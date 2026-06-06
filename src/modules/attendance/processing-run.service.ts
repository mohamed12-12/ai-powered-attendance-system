import { NotFoundError } from '../shared/errors';
import type { PrismaGateway } from '../shared/prisma-gateway';
import type {
  ProcessingRunStatus,
  ProcessingRunTriggerType,
} from './attendance.types';

export class ProcessingRunService {
  constructor(private readonly prisma: PrismaGateway) {}

  async createRun(input: {
    batchId: string;
    triggeredById?: string | null;
    triggerType?: ProcessingRunTriggerType;
  }): Promise<{ id: string; status: ProcessingRunStatus }> {
    const run = await this.prisma.processingRun.create({
      data: {
        batchId: input.batchId,
        triggeredById: input.triggeredById ?? null,
        triggerType: input.triggerType ?? 'UPLOAD',
        status: 'PENDING',
      },
    });

    return {
      id: run.id,
      status: run.status as ProcessingRunStatus,
    };
  }

  async markRunning(processingRunId: string): Promise<void> {
    await this.ensureRunExists(processingRunId);
    await this.prisma.processingRun.update({
      where: { id: processingRunId },
      data: {
        status: 'RUNNING',
        startedAt: new Date(),
      },
    });
  }

  async markCompleted(processingRunId: string): Promise<void> {
    await this.ensureRunExists(processingRunId);
    await this.prisma.processingRun.update({
      where: { id: processingRunId },
      data: {
        status: 'COMPLETED',
        completedAt: new Date(),
      },
    });
  }

  async markFailed(processingRunId: string): Promise<void> {
    await this.ensureRunExists(processingRunId);
    await this.prisma.processingRun.update({
      where: { id: processingRunId },
      data: {
        status: 'FAILED',
        completedAt: new Date(),
      },
    });
  }

  private async ensureRunExists(processingRunId: string): Promise<void> {
    const run = await this.prisma.processingRun.findUnique({
      where: { id: processingRunId },
    });

    if (!run) {
      throw new NotFoundError(`Processing run "${processingRunId}" was not found.`);
    }
  }
}
