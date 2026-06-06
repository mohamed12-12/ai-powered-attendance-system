export type UploadBatchStatus =
  | 'UPLOADED'
  | 'VALIDATING'
  | 'NEEDS_MAPPING'
  | 'READY_TO_PROCESS'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED';

export interface UploadBatchRecord {
  id: string;
  fileName: string;
  fileType: string;
  uploadedById: string | null;
  status: UploadBatchStatus;
  totalRows: number;
  validRows: number;
  errorRows: number;
  duplicateRows: number;
  createdAt?: Date;
  updatedAt?: Date;
  completedAt?: Date | null;
}

export interface CreateUploadBatchInput {
  fileName: string;
  fileType: string;
  uploadedById?: string | null;
}

export interface UpdateBatchCounts {
  totalRows?: number;
  validRows?: number;
  errorRows?: number;
  duplicateRows?: number;
}
