import { prismaGateway } from '@/lib/prisma';
import { AiExplanationService } from '@/modules/ai/ai-explanation.service';
import { OpenAiTextProvider } from '@/modules/ai/ai-provider';
import { AiReportExplanationService } from '@/modules/ai/ai-report-explanation.service';
import { AttendanceReportService } from '@/modules/reports/attendance-report.service';
import { ServiceUnavailableError } from '@/modules/shared/errors';

export const createAiReportExplanationService = (): AiReportExplanationService => {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new ServiceUnavailableError('AI explanations are not configured. Set OPENAI_API_KEY first.');
  }

  const model = process.env.OPENAI_MODEL?.trim() || 'gpt-5.2';
  const provider = new OpenAiTextProvider({ apiKey, model });
  const reportService = new AttendanceReportService(prismaGateway);
  const explanationService = new AiExplanationService(provider);
  return new AiReportExplanationService(reportService, explanationService);
};
