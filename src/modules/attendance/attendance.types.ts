export type AttendanceStatus =
  | 'MISSING_CHECK_IN'
  | 'MISSING_CHECK_OUT'
  | 'SHORTAGE'
  | 'COMPLETE'
  | 'OVERTIME'
  | 'WEEKEND'
  | 'HOLIDAY'
  | 'NOT_PROCESSED';

export type ProcessingRunStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';

export type ProcessingRunTriggerType = 'UPLOAD' | 'REPROCESS' | 'MANUAL_MAPPING' | 'POLICY_CHANGE';

export interface AttendanceSourcePunch {
  employeeId: string;
  fingerprintId: string;
  timestamp: Date;
  punchType: 0 | 1;
}

export interface AttendanceCalendarContext {
  requiredMinutes: number;
  holidayDateKeys: Set<string>;
}

export interface ComputedDailyAttendance {
  employeeId: string;
  attendanceDate: Date;
  attendanceDateKey: string;
  checkIn: Date | null;
  checkOut: Date | null;
  workedMinutes: number;
  requiredMinutes: number;
  shortageMinutes: number;
  overtimeMinutes: number;
  status: AttendanceStatus;
}

export interface AttendanceProcessingRequest {
  batchId: string;
  actorUserId?: string | null;
  triggerType?: ProcessingRunTriggerType;
}

export interface AttendanceProcessingResult {
  processingRunId: string;
  batchId: string;
  status: ProcessingRunStatus;
  processedEmployees: number;
  processedDays: number;
}
