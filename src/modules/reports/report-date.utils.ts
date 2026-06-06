import { dateKeyToUtcDate, toCairoDateKey } from '../attendance/attendance-date.utils';
import { ValidationError } from '../shared/errors';

const toDate = (value: string | Date): Date => (value instanceof Date ? value : new Date(value));

export const normalizeReportBoundary = (value?: string | Date | null): Date | null => {
  if (value === undefined || value === null) {
    return null;
  }

  const date = toDate(value);
  if (Number.isNaN(date.getTime())) {
    throw new ValidationError('Invalid report date.');
  }

  return dateKeyToUtcDate(toCairoDateKey(date));
};

export const toMonthKey = (date: Date): string => toCairoDateKey(date).slice(0, 7);
