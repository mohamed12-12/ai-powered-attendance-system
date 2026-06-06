import { ValidationError } from '../shared/errors';
import type { PrismaGateway } from '../shared/prisma-gateway';
import { RawPunchesService } from '../raw-punches/raw-punches.service';
import { UploadBatchesService } from '../upload-batches/upload-batches.service';
import type { ParsedUploadFile, UploadProcessingResult, UploadFileType } from './uploads.types';
import { CsvParserService } from './csv-parser.service';
import { DatParserService } from './dat-parser.service';
import { FileValidationService } from './file-validation.service';
import { RowValidationService } from './row-validation.service';
import { TxtParserService } from './txt-parser.service';
import { XlsxParserService } from './xlsx-parser.service';

export class UploadProcessingService {
  private readonly fileValidationService = new FileValidationService();
  private readonly csvParser = new CsvParserService();
  private readonly txtParser = new TxtParserService();
  private readonly datParser = new DatParserService();
  private readonly xlsxParser = new XlsxParserService();
  private readonly rowValidationService: RowValidationService;
  private readonly rawPunchesService: RawPunchesService;
  private readonly uploadBatchesService: UploadBatchesService;

  constructor(private readonly prisma: PrismaGateway) {
    this.rowValidationService = new RowValidationService(prisma);
    this.rawPunchesService = new RawPunchesService(prisma);
    this.uploadBatchesService = new UploadBatchesService(prisma);
  }

  async processUpload(batchId: string, fileName: string, content: string | Buffer): Promise<UploadProcessingResult> {
    const batch = await this.prisma.uploadBatch.findUnique({
      where: { id: batchId },
    });

    if (!batch) {
      throw new ValidationError(`Upload batch "${batchId}" was not found.`);
    }

    await this.uploadBatchesService.startValidation(batchId);

    let fileType: UploadFileType;
    try {
      fileType = this.fileValidationService.validateFileName(fileName);
    } catch (error) {
      await this.uploadBatchesService.attachProcessingErrors(batchId, [
        {
          errorType: 'INVALID_FILE_TYPE',
          message: error instanceof Error ? error.message : 'Unsupported file type.',
          rawData: {
            fileName,
          },
        },
      ]);

      await this.uploadBatchesService.markFailed(batchId, {
        totalRows: 0,
        validRows: 0,
        errorRows: 0,
        duplicateRows: 0,
      });

      return {
        batchId,
        status: 'FAILED',
        totalRows: 0,
        validRows: 0,
        errorRows: 0,
        duplicateRows: 0,
        unknownFingerprints: [],
      };
    }

    let parsedFile: ParsedUploadFile;
    try {
      parsedFile = this.parseContent(fileType, content);
    } catch (error) {
      await this.uploadBatchesService.attachProcessingErrors(batchId, [
        {
          errorType: 'INVALID_ROW_FORMAT',
          message: error instanceof Error ? error.message : 'Unable to parse uploaded file.',
          rawData: {
            fileName,
            fileType,
          },
        },
      ]);

      await this.uploadBatchesService.markFailed(batchId, {
        totalRows: 0,
        validRows: 0,
        errorRows: 0,
        duplicateRows: 0,
      });

      return {
        batchId,
        status: 'FAILED',
        totalRows: 0,
        validRows: 0,
        errorRows: 0,
        duplicateRows: 0,
        unknownFingerprints: [],
      };
    }

    const fileIssues = this.fileValidationService.validateParsedFile(parsedFile);

    if (fileIssues.length > 0) {
      await this.uploadBatchesService.attachProcessingErrors(
        batchId,
        fileIssues.map((issue) => ({
          errorType: issue.errorType,
          message: issue.message,
          rawData: issue.rawData ?? null,
        })),
      );

      await this.uploadBatchesService.markFailed(batchId, {
        totalRows: parsedFile.rows.length,
        validRows: 0,
        errorRows: 0,
        duplicateRows: 0,
      });

      return {
        batchId,
        status: 'FAILED',
        totalRows: parsedFile.rows.length,
        validRows: 0,
        errorRows: 0,
        duplicateRows: 0,
        unknownFingerprints: [],
      };
    }

    const validationResult = await this.rowValidationService.validateRows(parsedFile.rows);

    if (validationResult.rowErrors.length > 0) {
      await this.uploadBatchesService.attachValidationErrors(
        batchId,
        validationResult.rowErrors.map((issue) => ({
          rowNumber: issue.rowNumber,
          fingerprintId: issue.fingerprintId ?? null,
          errorType: issue.errorType,
          message: issue.message,
          rawData: issue.rawData ?? null,
        })),
      );
    }

    const ingestResult = await this.rawPunchesService.ingestRawPunches(batchId, validationResult.validRows);

    if (ingestResult.duplicateRows.length > 0) {
      await this.uploadBatchesService.attachValidationErrors(
        batchId,
        ingestResult.duplicateRows.map((duplicate) => ({
          rowNumber: duplicate.rowNumber,
          fingerprintId: duplicate.fingerprintId,
          errorType: 'DUPLICATE_PUNCH',
          message: 'Duplicate punch detected and ignored.',
          rawData: duplicate.rawData,
        })),
      );
    }

    const errorRows = validationResult.rowErrors.length;
    const duplicateRows = ingestResult.duplicates;
    const unknownFingerprints = ingestResult.unknownFingerprints;

    const status =
      unknownFingerprints.length > 0
        ? 'NEEDS_MAPPING'
        : 'READY_TO_PROCESS';

    await this.uploadBatchesService.setStatus(batchId, status, {
      totalRows: parsedFile.rows.length,
      validRows: ingestResult.inserted,
      errorRows,
      duplicateRows,
    });

    return {
      batchId,
      status,
      totalRows: parsedFile.rows.length,
      validRows: ingestResult.inserted,
      errorRows,
      duplicateRows,
      unknownFingerprints,
    };
  }

  private parseContent(fileType: UploadFileType, content: string | Buffer): ParsedUploadFile {
    if (fileType === 'xlsx') {
      if (!Buffer.isBuffer(content)) {
        throw new ValidationError('XLSX uploads must be provided as a buffer.');
      }

      return this.xlsxParser.parse(content);
    }

    if (typeof content !== 'string') {
      throw new ValidationError(`${fileType.toUpperCase()} uploads must be provided as text.`);
    }

    if (fileType === 'csv') {
      return this.csvParser.parse(content);
    }

    if (fileType === 'dat') {
      return this.datParser.parse(content);
    }

    return this.txtParser.parse(content);
  }
}
