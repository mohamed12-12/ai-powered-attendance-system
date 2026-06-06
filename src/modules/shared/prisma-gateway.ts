import type { EmployeeRecord } from '../employees/employee.types';
import type { RawPunchRecord } from '../raw-punches/raw-punches.types';
import type { UploadBatchRecord } from '../upload-batches/upload-batches.types';

export interface PrismaDelegate<TRecord> {
  create(args: Record<string, unknown>): Promise<TRecord>;
  update(args: Record<string, unknown>): Promise<TRecord>;
  findUnique(args: Record<string, unknown>): Promise<TRecord | null>;
  findMany(args?: Record<string, unknown>): Promise<TRecord[]>;
  upsert(args: Record<string, unknown>): Promise<TRecord>;
  createMany(args: Record<string, unknown>): Promise<{ count: number }>;
}

export interface UserRecord {
  id: string;
  email: string;
  displayName: string | null;
  role: string;
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface DepartmentRecord {
  id: string;
  name: string;
  code: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface DeviceRecord {
  id: string;
  deviceCode: string;
  name: string;
  location: string | null;
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface UnknownFingerprintRecord {
  id: string;
  fingerprintId: string;
  firstSeenAt: Date;
  lastSeenAt: Date;
  status: 'UNRESOLVED' | 'MAPPED' | 'IGNORED';
  mappedEmployeeId: string | null;
  createdAt?: Date;
  updatedAt?: Date;
  resolvedAt: Date | null;
}

export interface EmployeeFingerprintMappingRecord {
  id: string;
  employeeId: string;
  fingerprintId: string;
  unknownFingerprintId: string | null;
  mappedById: string | null;
  mappedAt: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ProcessingRunRecord {
  id: string;
  batchId: string | null;
  triggeredById: string | null;
  triggerType: string;
  status: string;
  dateFrom: Date | null;
  dateTo: Date | null;
  startedAt: Date | null;
  completedAt: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ProcessingErrorRecord {
  id: string;
  batchId: string | null;
  processingRunId: string | null;
  rowNumber: number | null;
  fingerprintId: string | null;
  errorType: string;
  message: string;
  rawData: Record<string, unknown> | null;
  createdAt?: Date;
}

export interface AttendanceAdjustmentRecord {
  id: string;
  employeeId: string;
  adjustmentDate: Date;
  adjustmentType: string;
  minutesDelta: number | null;
  reason: string;
  createdById: string | null;
  approvedById: string | null;
  approvedAt: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface AuditLogRecord {
  id: string;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  beforeData: Record<string, unknown> | null;
  afterData: Record<string, unknown> | null;
  metadata: Record<string, unknown> | null;
  createdAt?: Date;
}

export interface HolidayRecord {
  id: string;
  countryCode: string;
  holidayName: string;
  holidayDate: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface SystemSettingRecord {
  settingKey: string;
  settingValue: unknown;
  description: string | null;
  updatedById: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface UploadRowErrorRecord {
  id: string;
  batchId: string;
  rowNumber: number | null;
  fingerprintId: string | null;
  errorType: string;
  message: string;
  rawData: Record<string, unknown> | null;
  createdAt?: Date;
}

export interface DailyAttendanceRecord {
  id: string;
  employeeId: string;
  batchId: string | null;
  processingRunId: string | null;
  attendanceDate: Date;
  checkIn: Date | null;
  checkOut: Date | null;
  workedMinutes: number;
  requiredMinutes: number;
  shortageMinutes: number;
  overtimeMinutes: number;
  status:
    | 'MISSING_CHECK_IN'
    | 'MISSING_CHECK_OUT'
    | 'SHORTAGE'
    | 'COMPLETE'
    | 'OVERTIME'
    | 'WEEKEND'
    | 'HOLIDAY'
    | 'NOT_PROCESSED';
  createdAt?: Date;
  updatedAt?: Date;
}

export interface PrismaGateway {
  $transaction<T>(fn: (prisma: PrismaGateway) => Promise<T>): Promise<T>;
  user: PrismaDelegate<UserRecord>;
  department: PrismaDelegate<DepartmentRecord>;
  device: PrismaDelegate<DeviceRecord>;
  employee: PrismaDelegate<EmployeeRecord>;
  employeeFingerprintMapping: PrismaDelegate<EmployeeFingerprintMappingRecord>;
  uploadBatch: PrismaDelegate<UploadBatchRecord>;
  rawPunch: PrismaDelegate<RawPunchRecord>;
  dailyAttendance: PrismaDelegate<DailyAttendanceRecord>;
  processingRun: PrismaDelegate<ProcessingRunRecord>;
  processingError: PrismaDelegate<ProcessingErrorRecord>;
  attendanceAdjustment: PrismaDelegate<AttendanceAdjustmentRecord>;
  auditLog: PrismaDelegate<AuditLogRecord>;
  holiday: PrismaDelegate<HolidayRecord>;
  systemSetting: PrismaDelegate<SystemSettingRecord>;
  unknownFingerprint: PrismaDelegate<UnknownFingerprintRecord>;
  uploadRowError: PrismaDelegate<UploadRowErrorRecord>;
}
