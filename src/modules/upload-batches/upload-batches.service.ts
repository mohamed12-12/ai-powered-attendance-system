import { NotFoundError, ValidationError } from '../shared/errors';
import type { PrismaGateway } from '../shared/prisma-gateway';
import type {
  CreateUploadBatchInput,
  UpdateBatchCounts,
  UploadBatchRecord,
  UploadBatchStatus,
} from './upload-batches.types';

const allowedFileTypes = new Set(['csv', 'txt', 'dat', 'xlsx']);

const normalizeText = (value?: string | null): string | null => {
  if (value === undefined || value === null) {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

export class UploadBatchesService {
  constructor(private readonly prisma: PrismaGateway) {}

  async listBatches(): Promise<UploadBatchRecord[]> {
    return this.prisma.uploadBatch.findMany({
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  async getBatchById(batchId: string): Promise<UploadBatchRecord | null> {
    return this.prisma.uploadBatch.findUnique({
      where: { id: batchId },
    });
  }

  async createBatch(input: CreateUploadBatchInput): Promise<UploadBatchRecord> {
    const fileName = normalizeText(input.fileName);
    const fileType = normalizeText(input.fileType)?.toLowerCase();

    if (!fileName) {
      throw new ValidationError('File name is required.');
    }

    if (!fileType || !allowedFileTypes.has(fileType)) {
      throw new ValidationError('File type must be csv, txt, dat, or xlsx.');
    }

    return this.prisma.uploadBatch.create({
      data: {
        fileName,
        fileType,
        uploadedById: normalizeText(input.uploadedById),
        status: 'UPLOADED',
        totalRows: 0,
        validRows: 0,
        errorRows: 0,
        duplicateRows: 0,
      },
    });
  }

  async setStatus(batchId: string, status: UploadBatchStatus, counts?: UpdateBatchCounts): Promise<UploadBatchRecord> {
    await this.ensureBatchExists(batchId);

    return this.prisma.uploadBatch.update({
      where: { id: batchId },
      data: {
        status,
        ...counts,
        completedAt: status === 'COMPLETED' || status === 'FAILED' ? new Date() : undefined,
      },
    });
  }

  async startValidation(batchId: string): Promise<UploadBatchRecord> {
    return this.setStatus(batchId, 'VALIDATING');
  }

  async markNeedsMapping(batchId: string, counts?: UpdateBatchCounts): Promise<UploadBatchRecord> {
    return this.setStatus(batchId, 'NEEDS_MAPPING', counts);
  }

  async markReadyToProcess(batchId: string, counts?: UpdateBatchCounts): Promise<UploadBatchRecord> {
    return this.setStatus(batchId, 'READY_TO_PROCESS', counts);
  }

  async markProcessing(batchId: string): Promise<UploadBatchRecord> {
    return this.setStatus(batchId, 'PROCESSING');
  }

  async markCompleted(batchId: string, counts?: UpdateBatchCounts): Promise<UploadBatchRecord> {
    return this.setStatus(batchId, 'COMPLETED', counts);
  }

  async markFailed(batchId: string, counts?: UpdateBatchCounts): Promise<UploadBatchRecord> {
    return this.setStatus(batchId, 'FAILED', counts);
  }

  async attachValidationErrors(
    batchId: string,
    errors: Array<{
      rowNumber?: number | null;
      fingerprintId?: string | null;
      errorType:
        | 'INVALID_FILE_TYPE'
        | 'INVALID_ROW_FORMAT'
        | 'INVALID_TIMESTAMP'
        | 'INVALID_PUNCH_TYPE'
        | 'MISSING_REQUIRED_FIELD'
        | 'UNKNOWN_FINGERPRINT'
        | 'DUPLICATE_PUNCH';
      message: string;
      rawData?: Record<string, unknown> | null;
    }>,
  ): Promise<number> {
    if (errors.length === 0) {
      return 0;
    }

    await this.ensureBatchExists(batchId);

    const result = await this.prisma.uploadRowError.createMany({
      data: errors.map((error) => ({
        batchId,
        rowNumber: error.rowNumber ?? null,
        fingerprintId: normalizeText(error.fingerprintId),
        errorType: error.errorType,
        message: error.message,
        rawData: error.rawData ?? null,
      })),
    });

    return result.count;
  }

  async attachProcessingErrors(
    batchId: string,
    errors: Array<{
      processingRunId?: string | null;
      rowNumber?: number | null;
      fingerprintId?: string | null;
      errorType:
        | 'INVALID_FILE_TYPE'
        | 'INVALID_ROW_FORMAT'
        | 'INVALID_TIMESTAMP'
        | 'INVALID_PUNCH_TYPE'
        | 'MISSING_REQUIRED_FIELD'
        | 'UNKNOWN_FINGERPRINT'
        | 'DUPLICATE_PUNCH'
        | 'SYSTEM_ERROR';
      message: string;
      rawData?: Record<string, unknown> | null;
    }>,
  ): Promise<number> {
    if (errors.length === 0) {
      return 0;
    }

    await this.ensureBatchExists(batchId);

    const result = await this.prisma.processingError.createMany({
      data: errors.map((error) => ({
        batchId,
        processingRunId: error.processingRunId ?? null,
        rowNumber: error.rowNumber ?? null,
        fingerprintId: normalizeText(error.fingerprintId),
        errorType: error.errorType,
        message: error.message,
        rawData: error.rawData ?? null,
      })),
    });

    return result.count;
  }

  private async ensureBatchExists(batchId: string): Promise<void> {
    const batch = await this.prisma.uploadBatch.findUnique({
      where: { id: batchId },
    });

    if (!batch) {
      throw new NotFoundError(`Upload batch "${batchId}" was not found.`);
    }
  }
}
