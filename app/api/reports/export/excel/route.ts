import { reportExportQuerySchema } from '@/lib/api-schemas';
import { withApiRoute } from '@/lib/api-route';
import { prismaGateway } from '@/lib/prisma';
import { AttendanceReportService } from '@/modules/reports/attendance-report.service';
import { ExcelExportService } from '@/modules/reports/excel-export.service';

const getReportData = async (
  report: 'daily' | 'monthly' | 'employee' | 'exceptions' | 'overtime' | 'shortage',
  filters: Record<string, unknown>,
) => {
  const service = new AttendanceReportService(prismaGateway);

  switch (report) {
    case 'monthly':
      return service.getMonthlyAttendanceReport(filters);
    case 'employee':
      return service.getEmployeeAttendanceReport(filters);
    case 'exceptions':
      return service.getExceptionsReport(filters);
    case 'overtime':
      return service.getOvertimeReport(filters);
    case 'shortage':
      return service.getShortageReport(filters);
    case 'daily':
    default:
      return service.getDailyAttendanceReport(filters);
  }
};

export async function GET(request: Request) {
  return withApiRoute(async () => {
    const query = reportExportQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams.entries()));
    const report = query.report ?? 'daily';
    const data = await getReportData(report, {
      dateFrom: query.dateFrom ?? null,
      dateTo: query.dateTo ?? null,
      employeeId: query.employeeId ?? null,
      departmentId: query.departmentId ?? null,
      status: query.status ?? null,
    });

    const exporter = new ExcelExportService();
    const buffer = exporter.exportRows({
      sheetName: report === 'monthly' ? 'Monthly Attendance' : 'Attendance',
      fileName: `${report}-attendance.xlsx`,
      rows: data as unknown as Array<Record<string, unknown>>,
    });

    const bytes = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;

    return new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${report}-attendance.xlsx"`,
      },
    });
  });
}
