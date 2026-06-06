import { NextResponse } from 'next/server';
import { batchProcessSchema } from '@/lib/api-schemas';
import { withApiRoute } from '@/lib/api-route';
import { prismaGateway } from '@/lib/prisma';
import { BatchProcessingService } from '@/modules/attendance/batch-processing.service';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return withApiRoute(async () => {
    const { id } = await context.params;
    const body = batchProcessSchema.parse(await request.json());
    const service = new BatchProcessingService(prismaGateway);
    const result = await service.processBatch({
      batchId: id,
      actorUserId: body.actorUserId ?? null,
      triggerType: body.triggerType,
    });

    return NextResponse.json({ data: result });
  });
}
