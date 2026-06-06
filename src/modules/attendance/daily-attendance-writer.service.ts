import type { PrismaGateway } from '../shared/prisma-gateway';
import type { ComputedDailyAttendance } from './attendance.types';

export class DailyAttendanceWriterService {
  constructor(private readonly prisma: PrismaGateway) {}

  async writeDailyAttendance(
    rows: ComputedDailyAttendance[],
    context: { batchId: string; processingRunId: string },
  ): Promise<number> {
    let count = 0;

    for (const row of rows) {
      await this.prisma.dailyAttendance.upsert({
        where: {
          employeeId_attendanceDate: {
            employeeId: row.employeeId,
            attendanceDate: row.attendanceDate,
          },
        },
        create: {
          employeeId: row.employeeId,
          batchId: context.batchId,
          processingRunId: context.processingRunId,
          attendanceDate: row.attendanceDate,
          checkIn: row.checkIn,
          checkOut: row.checkOut,
          workedMinutes: row.workedMinutes,
          requiredMinutes: row.requiredMinutes,
          shortageMinutes: row.shortageMinutes,
          overtimeMinutes: row.overtimeMinutes,
          status: row.status,
        },
        update: {
          batchId: context.batchId,
          processingRunId: context.processingRunId,
          checkIn: row.checkIn,
          checkOut: row.checkOut,
          workedMinutes: row.workedMinutes,
          requiredMinutes: row.requiredMinutes,
          shortageMinutes: row.shortageMinutes,
          overtimeMinutes: row.overtimeMinutes,
          status: row.status,
        },
      });

      count += 1;
    }

    return count;
  }
}
