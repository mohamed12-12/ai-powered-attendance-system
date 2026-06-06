import { describe, expect, it } from 'vitest';
import { parseTimestampCairoLocal } from '../../../src/modules/uploads/upload-parser.utils';
import { AttendanceEngineService } from '../../../src/modules/attendance/attendance-engine.service';
import type { AttendanceCalendarContext, AttendanceSourcePunch } from '../../../src/modules/attendance/attendance.types';

const cairo = (value: string): Date => {
  const timestamp = parseTimestampCairoLocal(value);
  if (!timestamp) {
    throw new Error(`Unable to parse Cairo timestamp: ${value}`);
  }

  return timestamp;
};

const punch = (
  timestamp: string,
  punchType: 0 | 1,
  employeeId = 'emp-1',
  fingerprintId = 'FP001',
): AttendanceSourcePunch => ({
  employeeId,
  fingerprintId,
  timestamp: cairo(timestamp),
  punchType,
});

const context = (holidayDateKeys: string[] = []): AttendanceCalendarContext => ({
  requiredMinutes: 480,
  holidayDateKeys: new Set(holidayDateKeys),
});

describe('AttendanceEngineService', () => {
  const engine = new AttendanceEngineService();

  const cases: Array<{
    name: string;
    punches: AttendanceSourcePunch[];
    ctx?: AttendanceCalendarContext;
    expected: Array<{
      employeeId: string;
      attendanceDateKey: string;
      status: string;
      workedMinutes: number;
      checkIn?: string | null;
      checkOut?: string | null;
    }>;
  }> = [
    {
      name: 'normal workday',
      punches: [punch('2026-06-07 09:00:00', 0), punch('2026-06-07 17:00:00', 1)],
      expected: [
        {
          employeeId: 'emp-1',
          attendanceDateKey: '2026-06-07',
          status: 'COMPLETE',
          workedMinutes: 480,
          checkIn: cairo('2026-06-07 09:00:00').toISOString(),
          checkOut: cairo('2026-06-07 17:00:00').toISOString(),
        },
      ],
    },
    {
      name: 'overtime day',
      punches: [punch('2026-06-08 09:00:00', 0), punch('2026-06-08 18:00:00', 1)],
      expected: [
        {
          employeeId: 'emp-1',
          attendanceDateKey: '2026-06-08',
          status: 'OVERTIME',
          workedMinutes: 540,
          checkIn: cairo('2026-06-08 09:00:00').toISOString(),
          checkOut: cairo('2026-06-08 18:00:00').toISOString(),
        },
      ],
    },
    {
      name: 'shortage day',
      punches: [punch('2026-06-09 09:00:00', 0), punch('2026-06-09 16:00:00', 1)],
      expected: [
        {
          employeeId: 'emp-1',
          attendanceDateKey: '2026-06-09',
          status: 'SHORTAGE',
          workedMinutes: 420,
          checkIn: cairo('2026-06-09 09:00:00').toISOString(),
          checkOut: cairo('2026-06-09 16:00:00').toISOString(),
        },
      ],
    },
    {
      name: 'missing check-in',
      punches: [punch('2026-06-10 17:00:00', 1)],
      expected: [
        {
          employeeId: 'emp-1',
          attendanceDateKey: '2026-06-10',
          status: 'MISSING_CHECK_IN',
          workedMinutes: 0,
          checkIn: null,
          checkOut: cairo('2026-06-10 17:00:00').toISOString(),
        },
      ],
    },
    {
      name: 'missing check-out',
      punches: [punch('2026-06-11 09:00:00', 0)],
      expected: [
        {
          employeeId: 'emp-1',
          attendanceDateKey: '2026-06-11',
          status: 'MISSING_CHECK_OUT',
          workedMinutes: 0,
          checkIn: cairo('2026-06-11 09:00:00').toISOString(),
          checkOut: null,
        },
      ],
    },
    {
      name: 'duplicate check-in ignored',
      punches: [punch('2026-06-14 09:00:00', 0), punch('2026-06-14 09:00:00', 0), punch('2026-06-14 17:00:00', 1)],
      expected: [
        {
          employeeId: 'emp-1',
          attendanceDateKey: '2026-06-14',
          status: 'COMPLETE',
          workedMinutes: 480,
          checkIn: cairo('2026-06-14 09:00:00').toISOString(),
          checkOut: cairo('2026-06-14 17:00:00').toISOString(),
        },
      ],
    },
    {
      name: 'duplicate check-out ignored',
      punches: [punch('2026-06-15 09:00:00', 0), punch('2026-06-15 17:00:00', 1), punch('2026-06-15 17:00:00', 1)],
      expected: [
        {
          employeeId: 'emp-1',
          attendanceDateKey: '2026-06-15',
          status: 'COMPLETE',
          workedMinutes: 480,
          checkIn: cairo('2026-06-15 09:00:00').toISOString(),
          checkOut: cairo('2026-06-15 17:00:00').toISOString(),
        },
      ],
    },
    {
      name: 'multiple check-ins use first IN',
      punches: [punch('2026-06-16 08:55:00', 0), punch('2026-06-16 09:10:00', 0), punch('2026-06-16 17:00:00', 1)],
      expected: [
        {
          employeeId: 'emp-1',
          attendanceDateKey: '2026-06-16',
          status: 'OVERTIME',
          workedMinutes: 485,
          checkIn: cairo('2026-06-16 08:55:00').toISOString(),
          checkOut: cairo('2026-06-16 17:00:00').toISOString(),
        },
      ],
    },
    {
      name: 'multiple check-outs use last OUT',
      punches: [punch('2026-06-17 09:00:00', 0), punch('2026-06-17 16:30:00', 1), punch('2026-06-17 17:20:00', 1)],
      expected: [
        {
          employeeId: 'emp-1',
          attendanceDateKey: '2026-06-17',
          status: 'OVERTIME',
          workedMinutes: 500,
          checkIn: cairo('2026-06-17 09:00:00').toISOString(),
          checkOut: cairo('2026-06-17 17:20:00').toISOString(),
        },
      ],
    },
    {
      name: 'lunch break punches still use first IN and last OUT',
      punches: [
        punch('2026-06-18 08:30:00', 0),
        punch('2026-06-18 12:00:00', 1),
        punch('2026-06-18 13:00:00', 0),
        punch('2026-06-18 18:30:00', 1),
      ],
      expected: [
        {
          employeeId: 'emp-1',
          attendanceDateKey: '2026-06-18',
          status: 'OVERTIME',
          workedMinutes: 600,
          checkIn: cairo('2026-06-18 08:30:00').toISOString(),
          checkOut: cairo('2026-06-18 18:30:00').toISOString(),
        },
      ],
    },
    {
      name: 'weekend Friday punch',
      punches: [punch('2026-06-12 09:00:00', 0), punch('2026-06-12 13:00:00', 1)],
      expected: [
        {
          employeeId: 'emp-1',
          attendanceDateKey: '2026-06-12',
          status: 'WEEKEND',
          workedMinutes: 240,
          checkIn: cairo('2026-06-12 09:00:00').toISOString(),
          checkOut: cairo('2026-06-12 13:00:00').toISOString(),
        },
      ],
    },
    {
      name: 'weekend Saturday punch',
      punches: [punch('2026-06-13 09:00:00', 0), punch('2026-06-13 17:00:00', 1)],
      expected: [
        {
          employeeId: 'emp-1',
          attendanceDateKey: '2026-06-13',
          status: 'WEEKEND',
          workedMinutes: 480,
          checkIn: cairo('2026-06-13 09:00:00').toISOString(),
          checkOut: cairo('2026-06-13 17:00:00').toISOString(),
        },
      ],
    },
    {
      name: 'holiday punch',
      punches: [punch('2026-06-30 09:00:00', 0), punch('2026-06-30 17:00:00', 1)],
      ctx: context(['2026-06-30']),
      expected: [
        {
          employeeId: 'emp-1',
          attendanceDateKey: '2026-06-30',
          status: 'HOLIDAY',
          workedMinutes: 480,
          checkIn: cairo('2026-06-30 09:00:00').toISOString(),
          checkOut: cairo('2026-06-30 17:00:00').toISOString(),
        },
      ],
    },
    {
      name: 'holiday overtime still stays HOLIDAY',
      punches: [punch('2026-06-30 08:00:00', 0), punch('2026-06-30 18:00:00', 1)],
      ctx: context(['2026-06-30']),
      expected: [
        {
          employeeId: 'emp-1',
          attendanceDateKey: '2026-06-30',
          status: 'HOLIDAY',
          workedMinutes: 600,
          checkIn: cairo('2026-06-30 08:00:00').toISOString(),
          checkOut: cairo('2026-06-30 18:00:00').toISOString(),
        },
      ],
    },
    {
      name: 'checkout before check-in becomes missing checkout',
      punches: [punch('2026-07-05 08:00:00', 1), punch('2026-07-05 09:00:00', 0)],
      expected: [
        {
          employeeId: 'emp-1',
          attendanceDateKey: '2026-07-05',
          status: 'MISSING_CHECK_OUT',
          workedMinutes: 0,
          checkIn: cairo('2026-07-05 09:00:00').toISOString(),
          checkOut: null,
        },
      ],
    },
    {
      name: 'midnight boundary splits into two days',
      punches: [punch('2026-07-06 23:30:00', 0), punch('2026-07-07 00:15:00', 1)],
      expected: [
        {
          employeeId: 'emp-1',
          attendanceDateKey: '2026-07-06',
          status: 'MISSING_CHECK_OUT',
          workedMinutes: 0,
          checkIn: cairo('2026-07-06 23:30:00').toISOString(),
          checkOut: null,
        },
        {
          employeeId: 'emp-1',
          attendanceDateKey: '2026-07-07',
          status: 'MISSING_CHECK_IN',
          workedMinutes: 0,
          checkIn: null,
          checkOut: cairo('2026-07-07 00:15:00').toISOString(),
        },
      ],
    },
    {
      name: 'multiple employees same date',
      punches: [
        punch('2026-07-08 09:00:00', 0, 'emp-1', 'FP001'),
        punch('2026-07-08 17:00:00', 1, 'emp-1', 'FP001'),
        punch('2026-07-08 10:00:00', 0, 'emp-2', 'FP002'),
        punch('2026-07-08 16:00:00', 1, 'emp-2', 'FP002'),
      ],
      expected: [
        {
          employeeId: 'emp-1',
          attendanceDateKey: '2026-07-08',
          status: 'COMPLETE',
          workedMinutes: 480,
          checkIn: cairo('2026-07-08 09:00:00').toISOString(),
          checkOut: cairo('2026-07-08 17:00:00').toISOString(),
        },
        {
          employeeId: 'emp-2',
          attendanceDateKey: '2026-07-08',
          status: 'SHORTAGE',
          workedMinutes: 360,
          checkIn: cairo('2026-07-08 10:00:00').toISOString(),
          checkOut: cairo('2026-07-08 16:00:00').toISOString(),
        },
      ],
    },
    {
      name: 'single IN only',
      punches: [punch('2026-07-09 09:00:00', 0)],
      expected: [
        {
          employeeId: 'emp-1',
          attendanceDateKey: '2026-07-09',
          status: 'MISSING_CHECK_OUT',
          workedMinutes: 0,
          checkIn: cairo('2026-07-09 09:00:00').toISOString(),
          checkOut: null,
        },
      ],
    },
    {
      name: 'single OUT only',
      punches: [punch('2026-07-09 17:00:00', 1)],
      expected: [
        {
          employeeId: 'emp-1',
          attendanceDateKey: '2026-07-09',
          status: 'MISSING_CHECK_IN',
          workedMinutes: 0,
          checkIn: null,
          checkOut: cairo('2026-07-09 17:00:00').toISOString(),
        },
      ],
    },
    {
      name: 'no punches returns no rows',
      punches: [],
      expected: [],
    },
  ];

  it.each(cases)('$name', ({ punches, ctx, expected }) => {
    const result = engine.calculateDailyAttendance(punches, ctx ?? context());

    expect(result).toHaveLength(expected.length);
    expect(
      result.map((row) => ({
        employeeId: row.employeeId,
        attendanceDateKey: row.attendanceDateKey,
        status: row.status,
        workedMinutes: row.workedMinutes,
        checkIn: row.checkIn ? row.checkIn.toISOString() : null,
        checkOut: row.checkOut ? row.checkOut.toISOString() : null,
      })),
    ).toEqual(expected);
  });
});
