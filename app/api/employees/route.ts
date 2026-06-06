import { NextResponse } from 'next/server';
import { employeeCreateSchema } from '@/lib/api-schemas';
import { withApiRoute } from '@/lib/api-route';
import { prismaGateway } from '@/lib/prisma';
import { EmployeeService } from '@/modules/employees/employee.service';

export async function GET() {
  return withApiRoute(async () => {
    const service = new EmployeeService(prismaGateway);
    const employees = await service.listEmployees();
    return NextResponse.json({ data: employees });
  });
}

export async function POST(request: Request) {
  return withApiRoute(async () => {
    const body = employeeCreateSchema.parse(await request.json());
    const service = new EmployeeService(prismaGateway);
    const employee = await service.createEmployee(body);
    return NextResponse.json({ data: employee }, { status: 201 });
  });
}
