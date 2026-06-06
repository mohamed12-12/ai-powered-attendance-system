import { NextResponse } from 'next/server';
import { withApiRoute } from '@/lib/api-route';
import { NotFoundError } from '@/modules/shared/errors';
import { prismaGateway } from '@/lib/prisma';
import { UploadBatchesService } from '@/modules/upload-batches/upload-batches.service';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  return withApiRoute(async () => {
    const { id } = await context.params;
    const service = new UploadBatchesService(prismaGateway);
    const batch = await service.getBatchById(id);
    if (!batch) {
      throw new NotFoundError(`Upload batch "${id}" was not found.`);
    }

    return NextResponse.json({ data: batch });
  });
}
