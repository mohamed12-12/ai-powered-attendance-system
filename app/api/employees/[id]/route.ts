import { NextResponse } from 'next/server';
import { employeeUpdateSchema } from '@/lib/api-schemas';
import { withApiRoute } from '@/lib/api-route';
import { prismaGateway } from '@/lib/prisma';
import { EmployeeService } from '@/modules/employees/employee.service';

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return withApiRoute(async () => {
    const { id } = await context.params;
    const body = employeeUpdateSchema.parse(await request.json());
    const service = new EmployeeService(prismaGateway);
    const employee = await service.updateEmployee(id, body);
    return NextResponse.json({ data: employee });
  });
}
