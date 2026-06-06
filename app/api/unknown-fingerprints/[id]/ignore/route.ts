import { NextResponse } from 'next/server';
import { unknownFingerprintIgnoreSchema } from '@/lib/api-schemas';
import { withApiRoute } from '@/lib/api-route';
import { prismaGateway } from '@/lib/prisma';
import { UnknownFingerprintService } from '@/modules/unknown-fingerprints/unknown-fingerprint.service';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return withApiRoute(async () => {
    const { id } = await context.params;
    const body = unknownFingerprintIgnoreSchema.parse(await request.json());
    const service = new UnknownFingerprintService(prismaGateway);
    const result = await service.ignoreUnknownFingerprint({
      batchId: body.batchId,
      fingerprintId: id,
      actorUserId: body.actorUserId ?? null,
    });

    return NextResponse.json({ data: result });
  });
}
