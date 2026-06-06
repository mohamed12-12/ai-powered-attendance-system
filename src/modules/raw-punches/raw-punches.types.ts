export interface RawPunchInput {
  rowNumber?: number;
  fingerprintId: string;
  timestamp: string | Date;
  punchType: number;
  deviceId?: string | null;
  rawData?: Record<string, unknown>;
}

export interface DuplicateRawPunch {
  rowNumber: number;
  fingerprintId: string;
  sourceHash: string;
  rawData: Record<string, unknown>;
}

export interface RawPunchRecord {
  id: string;
  batchId: string;
  fingerprintId: string;
  timestamp: Date;
  punchType: number;
  deviceId: string | null;
  sourceHash: string;
  isDuplicate: boolean;
  rawData: Record<string, unknown>;
  createdAt?: Date;
}

export interface IngestRawPunchesResult {
  inserted: number;
  duplicates: number;
  duplicateRows: DuplicateRawPunch[];
  validRows: number;
  errorRows: number;
  unknownFingerprints: string[];
  validationErrors: Array<{
    rowNumber: number;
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
  }>;
}
