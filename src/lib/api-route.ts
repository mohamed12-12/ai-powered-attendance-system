import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { ConflictError, NotFoundError, ServiceUnavailableError, ValidationError } from '@/modules/shared/errors';

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

const buildErrorResponse = (status: number, code: string, message: string, details?: unknown): NextResponse<ApiErrorBody> =>
  NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details === undefined ? {} : { details }),
      },
    },
    { status },
  );

export const handleApiError = (error: unknown): NextResponse<ApiErrorBody> => {
  if (error instanceof ValidationError) {
    return buildErrorResponse(400, 'VALIDATION_ERROR', error.message);
  }

  if (error instanceof ConflictError) {
    return buildErrorResponse(409, 'CONFLICT', error.message);
  }

  if (error instanceof NotFoundError) {
    return buildErrorResponse(404, 'NOT_FOUND', error.message);
  }

  if (error instanceof ServiceUnavailableError) {
    return buildErrorResponse(503, 'SERVICE_UNAVAILABLE', error.message);
  }

  if (error instanceof ZodError) {
    return buildErrorResponse(400, 'INVALID_REQUEST', 'Request validation failed.', error.issues);
  }

  const message = error instanceof Error ? error.message : 'Internal server error.';
  return buildErrorResponse(500, 'INTERNAL_ERROR', message);
};

export const withApiRoute = async (handler: () => Promise<Response> | Response): Promise<Response> => {
  try {
    return await handler();
  } catch (error) {
    return handleApiError(error);
  }
};
