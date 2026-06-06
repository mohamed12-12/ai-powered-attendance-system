import type { AttendanceStatus } from '../attendance/attendance.types';

export interface ReportFilters {
  dateFrom?: string | Date | null;
  dateTo?: string | Date | null;
  employeeId?: string | null;
  departmentId?: string | null;
  status?: AttendanceStatus | null;
}

export interface AttendanceReportRow {
  employeeId: string;
  employeeName: string;
  departmentId: string | null;
  departmentName: string | null;
  attendanceDate: Date;
  attendanceDateKey: string;
  checkIn: Date | null;
  checkOut: Date | null;
  workedMinutes: number;
  requiredMinutes: number;
  shortageMinutes: number;
  overtimeMinutes: number;
  status: AttendanceStatus;
  batchId: string | null;
  processingRunId: string | null;
}

export interface MonthlyAttendanceReportRow {
  monthKey: string;
  employeeId: string;
  employeeName: string;
  departmentId: string | null;
  departmentName: string | null;
  totalDays: number;
  completeDays: number;
  weekendDays: number;
  holidayDays: number;
  missingCheckInDays: number;
  missingCheckOutDays: number;
  shortageDays: number;
  overtimeDays: number;
  totalWorkedMinutes: number;
  totalRequiredMinutes: number;
  totalShortageMinutes: number;
  totalOvertimeMinutes: number;
}

export interface EmployeeDirectoryEntry {
  id: string;
  name: string;
  departmentId: string | null;
}
