import { NextResponse } from 'next/server';
import { z } from 'zod';
import { withApiRoute } from '@/lib/api-route';
import { prismaGateway } from '@/lib/prisma';
import { UploadBatchesService } from '@/modules/upload-batches/upload-batches.service';
import { UploadProcessingService } from '@/modules/uploads/upload-processing.service';

const uploadFormSchema = z.object({
  file: z.instanceof(File),
  uploadedById: z.string().trim().min(1).optional().nullable(),
});

export async function GET() {
  return withApiRoute(async () => {
    const service = new UploadBatchesService(prismaGateway);
    const batches = await service.listBatches();
    return NextResponse.json({ data: batches });
  });
}

export async function POST(request: Request) {
  return withApiRoute(async () => {
    const formData = await request.formData();
    const parsed = uploadFormSchema.parse({
      file: formData.get('file'),
      uploadedById: formData.get('uploadedById'),
    });

    const batchService = new UploadBatchesService(prismaGateway);
    const batch = await batchService.createBatch({
      fileName: parsed.file.name,
      fileType: parsed.file.name.split('.').pop() ?? '',
      uploadedById: parsed.uploadedById ?? null,
    });

    const processingService = new UploadProcessingService(prismaGateway);
    const fileType = parsed.file.name.toLowerCase().endsWith('.xlsx') ? 'buffer' : 'text';
    const content =
      fileType === 'buffer' ? Buffer.from(await parsed.file.arrayBuffer()) : await parsed.file.text();

    const result = await processingService.processUpload(batch.id, parsed.file.name, content);

    return NextResponse.json({ data: { batch, processing: result } }, { status: 201 });
  });
}
