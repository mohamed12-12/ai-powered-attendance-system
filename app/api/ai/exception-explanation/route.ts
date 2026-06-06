import { NextResponse } from 'next/server';
import { aiExceptionExplanationSchema } from '@/lib/api-schemas';
import { withApiRoute } from '@/lib/api-route';
import { createAiReportExplanationService } from '@/lib/ai-service';

export async function POST(request: Request) {
  return withApiRoute(async () => {
    const body = aiExceptionExplanationSchema.parse(await request.json());
    const service = createAiReportExplanationService();
    const data = await service.explainExceptions(body.filters);

    return NextResponse.json({ data });
  });
}
