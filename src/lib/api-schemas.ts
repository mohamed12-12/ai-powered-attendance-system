import { z } from 'zod';

export const attendanceStatusSchema = z.enum([
  'MISSING_CHECK_IN',
  'MISSING_CHECK_OUT',
  'SHORTAGE',
  'COMPLETE',
  'OVERTIME',
  'WEEKEND',
  'HOLIDAY',
  'NOT_PROCESSED',
]);

export const employeeCreateSchema = z.object({
  name: z.string().trim().min(1),
  fingerprintId: z.string().trim().min(1).optional().nullable(),
  departmentId: z.string().trim().min(1).optional().nullable(),
  jobTitle: z.string().trim().min(1).optional().nullable(),
  hireDate: z.union([z.string().trim().min(1), z.date()]).optional().nullable(),
  isActive: z.boolean().optional(),
});

export const employeeUpdateSchema = employeeCreateSchema.partial().extend({
  name: z.string().trim().min(1).optional(),
});

export const unknownFingerprintMapExistingSchema = z.object({
  batchId: z.string().trim().min(1),
  employeeId: z.string().trim().min(1),
  actorUserId: z.string().trim().min(1).optional().nullable(),
});

export const unknownFingerprintCreateAndMapSchema = z.object({
  batchId: z.string().trim().min(1),
  name: z.string().trim().min(1),
  departmentId: z.string().trim().min(1).optional().nullable(),
  jobTitle: z.string().trim().min(1).optional().nullable(),
  hireDate: z.union([z.string().trim().min(1), z.date()]).optional().nullable(),
  isActive: z.boolean().optional(),
  actorUserId: z.string().trim().min(1).optional().nullable(),
});

export const unknownFingerprintIgnoreSchema = z.object({
  batchId: z.string().trim().min(1),
  actorUserId: z.string().trim().min(1).optional().nullable(),
});

export const batchProcessSchema = z.object({
  actorUserId: z.string().trim().min(1).optional().nullable(),
  triggerType: z.enum(['UPLOAD', 'REPROCESS', 'MANUAL_MAPPING', 'POLICY_CHANGE']).optional(),
});

export const reportFiltersSchema = z.object({
  dateFrom: z.string().trim().min(1).optional().nullable(),
  dateTo: z.string().trim().min(1).optional().nullable(),
  employeeId: z.string().trim().min(1).optional().nullable(),
  departmentId: z.string().trim().min(1).optional().nullable(),
  status: attendanceStatusSchema.optional().nullable(),
});

export const reportExportQuerySchema = reportFiltersSchema.extend({
  report: z.enum(['daily', 'monthly', 'employee', 'exceptions', 'overtime', 'shortage']).optional(),
});

export const aiReportKindSchema = z.enum(['daily', 'monthly', 'employee', 'exceptions', 'overtime', 'shortage']);

export const aiExplanationFiltersSchema = reportFiltersSchema.optional().default({});

export const aiReportSummarySchema = z.object({
  report: aiReportKindSchema,
  filters: aiExplanationFiltersSchema,
});

export const aiExceptionExplanationSchema = z.object({
  filters: aiExplanationFiltersSchema,
});

export const aiAnomalyExplanationSchema = z.object({
  filters: aiExplanationFiltersSchema,
});
