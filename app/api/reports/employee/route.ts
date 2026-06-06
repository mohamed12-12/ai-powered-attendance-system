import { NextResponse } from 'next/server';
import { reportFiltersSchema } from '@/lib/api-schemas';
import { withApiRoute } from '@/lib/api-route';
import { prismaGateway } from '@/lib/prisma';
import { AttendanceReportService } from '@/modules/reports/attendance-report.service';

export async function GET(request: Request) {
  return withApiRoute(async () => {
    const filters = reportFiltersSchema.parse(Object.fromEntries(new URL(request.url).searchParams.entries()));
    const service = new AttendanceReportService(prismaGateway);
    const data = await service.getEmployeeAttendanceReport(filters);
    return NextResponse.json({ data });
  });
}
