import { compareDates, dateKeyToUtcDate, isWeekendDateKey, toCairoDateKey } from './attendance-date.utils';
import type {
  AttendanceCalendarContext,
  AttendanceSourcePunch,
  AttendanceStatus,
  ComputedDailyAttendance,
} from './attendance.types';

interface PunchGroup {
  employeeId: string;
  attendanceDateKey: string;
  punches: AttendanceSourcePunch[];
}

const getStatus = (args: {
  attendanceDateKey: string;
  checkIn: Date | null;
  checkOut: Date | null;
  workedMinutes: number;
  requiredMinutes: number;
  holidayDateKeys: Set<string>;
}): AttendanceStatus => {
  if (args.holidayDateKeys.has(args.attendanceDateKey)) {
    return 'HOLIDAY';
  }

  if (isWeekendDateKey(args.attendanceDateKey)) {
    return 'WEEKEND';
  }

  if (!args.checkIn && args.checkOut) {
    return 'MISSING_CHECK_IN';
  }

  if (args.checkIn && !args.checkOut) {
    return 'MISSING_CHECK_OUT';
  }

  if (!args.checkIn && !args.checkOut) {
    return 'NOT_PROCESSED';
  }

  if (args.workedMinutes > args.requiredMinutes) {
    return 'OVERTIME';
  }

  if (args.workedMinutes < args.requiredMinutes) {
    return 'SHORTAGE';
  }

  return 'COMPLETE';
};

const minuteDifference = (start: Date, end: Date): number => Math.floor((end.getTime() - start.getTime()) / 60000);

export class AttendanceEngineService {
  calculateDailyAttendance(
    punches: AttendanceSourcePunch[],
    context: AttendanceCalendarContext,
  ): ComputedDailyAttendance[] {
    const groups = new Map<string, PunchGroup>();

    for (const punch of punches) {
      const attendanceDateKey = toCairoDateKey(punch.timestamp);
      const groupKey = `${punch.employeeId}|${attendanceDateKey}`;
      const existing = groups.get(groupKey);

      if (existing) {
        existing.punches.push(punch);
      } else {
        groups.set(groupKey, {
          employeeId: punch.employeeId,
          attendanceDateKey,
          punches: [punch],
        });
      }
    }

    const results: ComputedDailyAttendance[] = [];

    for (const group of groups.values()) {
      const orderedPunches = [...group.punches].sort((left, right) => compareDates(left.timestamp, right.timestamp));
      const checkInPunch = orderedPunches.find((punch) => punch.punchType === 0) ?? null;
      const checkOutPunch = [...orderedPunches].reverse().find((punch) => punch.punchType === 1) ?? null;

      const checkIn = checkInPunch?.timestamp ?? null;
      const rawCheckOut = checkOutPunch?.timestamp ?? null;
      const checkOut =
        checkIn && rawCheckOut && rawCheckOut.getTime() < checkIn.getTime() ? null : rawCheckOut;
      const workedMinutes = checkIn && checkOut ? Math.max(minuteDifference(checkIn, checkOut), 0) : 0;
      const shortageMinutes = Math.max(context.requiredMinutes - workedMinutes, 0);
      const overtimeMinutes = Math.max(workedMinutes - context.requiredMinutes, 0);

      results.push({
        employeeId: group.employeeId,
        attendanceDateKey: group.attendanceDateKey,
        attendanceDate: dateKeyToUtcDate(group.attendanceDateKey),
        checkIn,
        checkOut,
        workedMinutes,
        requiredMinutes: context.requiredMinutes,
        shortageMinutes,
        overtimeMinutes,
        status: getStatus({
          attendanceDateKey: group.attendanceDateKey,
          checkIn,
          checkOut,
          workedMinutes,
          requiredMinutes: context.requiredMinutes,
          holidayDateKeys: context.holidayDateKeys,
        }),
      });
    }

    return results.sort((left, right) => {
      const employeeCompare = left.employeeId.localeCompare(right.employeeId);
      if (employeeCompare !== 0) {
        return employeeCompare;
      }

      return left.attendanceDate.getTime() - right.attendanceDate.getTime();
    });
  }
}
