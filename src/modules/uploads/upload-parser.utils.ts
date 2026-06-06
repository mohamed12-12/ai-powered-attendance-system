export const SUPPORTED_HEADERS = new Set([
  'employee_id',
  'fingerprint_id',
  'timestamp',
  'device_id',
  'punch_type',
  'verify_type',
  'reserved',
]);

export const REQUIRED_HEADERS = new Set([
  'timestamp',
  'punch_type',
]);

export const normalizeHeader = (header: string): string => {
  const cleaned = header
    .trim()
    .replace(/^\uFEFF/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  return cleaned;
};

export const normalizeCell = (value: unknown): string | null => {
  if (value === undefined || value === null) {
    return null;
  }

  const stringValue = String(value).trim();
  return stringValue.length > 0 ? stringValue : null;
};

const TIMEZONE_PATTERN = /(Z|[+-]\d{2}:?\d{2})$/i;

const getTimeZoneOffsetMinutes = (date: Date, timeZone: string): number => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date);

  const values: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      values[part.type] = part.value;
    }
  }

  const asUtc = Date.UTC(
    Number(values.year),
    Number(values.month) - 1,
    Number(values.day),
    Number(values.hour),
    Number(values.minute),
    Number(values.second),
  );

  return Math.round((asUtc - date.getTime()) / 60000);
};

export const parseTimestampCairoLocal = (value: string): Date | null => {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }

  if (TIMEZONE_PATTERN.test(trimmed)) {
    const timestamp = new Date(trimmed);
    return Number.isNaN(timestamp.getTime()) ? null : timestamp;
  }

  const match = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2})(?::(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?)?$/,
  );

  if (!match) {
    return null;
  }

  const [, year, month, day, hour = '0', minute = '0', second = '0', millisecond = '0'] = match;
  const localAsUtc = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
    Number(millisecond.padEnd(3, '0')),
  );

  let utcInstant = localAsUtc;
  for (let iteration = 0; iteration < 2; iteration += 1) {
    const offsetMinutes = getTimeZoneOffsetMinutes(new Date(utcInstant), 'Africa/Cairo');
    const candidate = localAsUtc - offsetMinutes * 60000;
    if (candidate === utcInstant) {
      break;
    }
    utcInstant = candidate;
  }

  const timestamp = new Date(utcInstant);
  return Number.isNaN(timestamp.getTime()) ? null : timestamp;
};

export const parseDelimitedText = (text: string, delimiter: string): string[][] => {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  const pushCell = (): void => {
    currentRow.push(currentCell);
    currentCell = '';
  };

  const pushRow = (): void => {
    const row = currentRow.map((cell) => cell.trim());
    if (row.some((cell) => cell.length > 0)) {
      rows.push(row);
    }
    currentRow = [];
  };

  const source = text.replace(/^\uFEFF/, '');

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    const next = source[index + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        currentCell += '"';
        index += 1;
        continue;
      }

      if (char === '"') {
        inQuotes = false;
        continue;
      }

      currentCell += char;
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      continue;
    }

    if (char === delimiter) {
      pushCell();
      continue;
    }

    if (char === '\r') {
      continue;
    }

    if (char === '\n') {
      pushCell();
      pushRow();
      continue;
    }

    currentCell += char;
  }

  pushCell();
  pushRow();

  return rows;
};

export const rowsToObjects = (rows: string[][]): Array<Record<string, string | null>> => {
  if (rows.length === 0) {
    return [];
  }

  const headers = rows[0].map(normalizeHeader);
  const result: Array<Record<string, string | null>> = [];

  for (let index = 1; index < rows.length; index += 1) {
    const row = rows[index];
    const record: Record<string, string | null> = {};

    headers.forEach((header, headerIndex) => {
      record[header] = normalizeCell(row[headerIndex] ?? null);
    });

    if (Object.values(record).some((value) => value !== null)) {
      result.push(record);
    }
  }

  return result;
};
