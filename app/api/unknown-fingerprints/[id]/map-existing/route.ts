import { NextResponse } from 'next/server';
import { unknownFingerprintMapExistingSchema } from '@/lib/api-schemas';
import { withApiRoute } from '@/lib/api-route';
import { prismaGateway } from '@/lib/prisma';
import { UnknownFingerprintService } from '@/modules/unknown-fingerprints/unknown-fingerprint.service';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return withApiRoute(async () => {
    const { id } = await context.params;
    const body = unknownFingerprintMapExistingSchema.parse(await request.json());
    const service = new UnknownFingerprintService(prismaGateway);
    const result = await service.mapToExistingEmployee({
      batchId: body.batchId,
      fingerprintId: id,
      employeeId: body.employeeId,
      actorUserId: body.actorUserId ?? null,
    });

    return NextResponse.json({ data: result });
  });
}
