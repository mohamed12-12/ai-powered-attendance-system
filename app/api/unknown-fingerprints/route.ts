import { NextResponse } from 'next/server';
import { z } from 'zod';
import { withApiRoute } from '@/lib/api-route';
import { prismaGateway } from '@/lib/prisma';
import { UnknownFingerprintService } from '@/modules/unknown-fingerprints/unknown-fingerprint.service';

const querySchema = z.object({
  batchId: z.string().trim().min(1),
});

export async function GET(request: Request) {
  return withApiRoute(async () => {
    const searchParams = Object.fromEntries(new URL(request.url).searchParams.entries());
    const { batchId } = querySchema.parse(searchParams);
    const service = new UnknownFingerprintService(prismaGateway);
    const data = await service.listUnresolvedByBatch(batchId);
    return NextResponse.json({ data });
  });
}
