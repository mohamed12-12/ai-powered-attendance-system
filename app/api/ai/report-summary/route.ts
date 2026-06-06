import { NextResponse } from 'next/server';
import { aiReportSummarySchema } from '@/lib/api-schemas';
import { withApiRoute } from '@/lib/api-route';
import { createAiReportExplanationService } from '@/lib/ai-service';

export async function POST(request: Request) {
  return withApiRoute(async () => {
    const body = aiReportSummarySchema.parse(await request.json());
    const service = createAiReportExplanationService();
    const data = await service.summarizeReport({
      report: body.report,
      filters: body.filters,
    });

    return NextResponse.json({ data });
  });
}
