const CAIRO_TIME_ZONE = 'Africa/Cairo';

const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: CAIRO_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export const toCairoDateKey = (date: Date): string => {
  const parts = dateFormatter.formatToParts(date);
  const values: Record<string, string> = {};

  for (const part of parts) {
    if (part.type !== 'literal') {
      values[part.type] = part.value;
    }
  }

  return `${values.year}-${values.month}-${values.day}`;
};

export const dateKeyToUtcDate = (dateKey: string): Date => {
  const timestamp = new Date(`${dateKey}T00:00:00.000Z`);
  return timestamp;
};

export const isWeekendDateKey = (dateKey: string): boolean => {
  const dayOfWeek = dateKeyToUtcDate(dateKey).getUTCDay();
  return dayOfWeek === 5 || dayOfWeek === 6;
};

export const compareDates = (left: Date, right: Date): number => left.getTime() - right.getTime();
