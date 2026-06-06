export interface UnknownFingerprintSummary {
  fingerprintId: string;
  firstSeenAt: Date;
  lastSeenAt: Date;
  resolvedAt: Date | null;
  mappedEmployeeId: string | null;
  status: 'UNRESOLVED' | 'MAPPED' | 'IGNORED';
  batchPunchCount: number;
}

export interface MapUnknownFingerprintToEmployeeInput {
  batchId: string;
  fingerprintId: string;
  employeeId: string;
  actorUserId?: string | null;
}

export interface CreateEmployeeAndMapFingerprintInput {
  batchId: string;
  fingerprintId: string;
  name: string;
  departmentId?: string | null;
  jobTitle?: string | null;
  hireDate?: string | Date | null;
  isActive?: boolean;
  actorUserId?: string | null;
}

export interface IgnoreUnknownFingerprintInput {
  batchId: string;
  fingerprintId: string;
  actorUserId?: string | null;
}

export interface UnknownFingerprintWorkflowResult {
  batchId: string;
  fingerprintId: string;
  status: 'UNRESOLVED' | 'MAPPED' | 'IGNORED';
  batchStatus: 'UPLOADED' | 'VALIDATING' | 'NEEDS_MAPPING' | 'READY_TO_PROCESS' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
}
