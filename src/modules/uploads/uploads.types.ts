import type { ProcessingErrorType, UploadRowErrorType } from '@prisma/client';

export type UploadFileType = 'csv' | 'txt' | 'dat' | 'xlsx';

export interface ParsedUploadRow {
  rowNumber: number;
  values: Record<string, string | null>;
}

export interface ParsedUploadFile {
  fileType: UploadFileType;
  headers: string[];
  rows: ParsedUploadRow[];
}

export interface NormalizedUploadRow {
  rowNumber: number;
  fingerprintId: string;
  timestamp: Date;
  punchType: 0 | 1;
  deviceId: string | null;
  rawData: Record<string, unknown>;
}

export interface FileValidationIssue {
  errorType: ProcessingErrorType;
  message: string;
  rawData?: Record<string, unknown> | null;
}

export interface RowValidationIssue {
  rowNumber: number;
  fingerprintId?: string | null;
  errorType: UploadRowErrorType;
  message: string;
  rawData?: Record<string, unknown> | null;
}

export interface UploadProcessingResult {
  batchId: string;
  status: 'UPLOADED' | 'VALIDATING' | 'NEEDS_MAPPING' | 'READY_TO_PROCESS' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  totalRows: number;
  validRows: number;
  errorRows: number;
  duplicateRows: number;
  unknownFingerprints: string[];
}
