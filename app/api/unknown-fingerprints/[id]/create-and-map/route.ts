import { NextResponse } from 'next/server';
import { unknownFingerprintCreateAndMapSchema } from '@/lib/api-schemas';
import { withApiRoute } from '@/lib/api-route';
import { prismaGateway } from '@/lib/prisma';
import { UnknownFingerprintService } from '@/modules/unknown-fingerprints/unknown-fingerprint.service';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return withApiRoute(async () => {
    const { id } = await context.params;
    const body = unknownFingerprintCreateAndMapSchema.parse(await request.json());
    const service = new UnknownFingerprintService(prismaGateway);
    const result = await service.createEmployeeAndMapFingerprint({
      batchId: body.batchId,
      fingerprintId: id,
      name: body.name,
      departmentId: body.departmentId ?? null,
      jobTitle: body.jobTitle ?? null,
      hireDate: body.hireDate ?? null,
      isActive: body.isActive,
      actorUserId: body.actorUserId ?? null,
    });

    return NextResponse.json({ data: result }, { status: 201 });
  });
}
