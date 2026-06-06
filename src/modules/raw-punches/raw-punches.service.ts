import { createHash } from 'node:crypto';
import { ValidationError } from '../shared/errors';
import type { PrismaGateway } from '../shared/prisma-gateway';
import type {
  IngestRawPunchesResult,
  RawPunchInput,
  RawPunchRecord,
} from './raw-punches.types';

const normalizeText = (value?: string | null): string | null => {
  if (value === undefined || value === null) {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const normalizeTimestamp = (value: string | Date): Date => {
  const timestamp = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(timestamp.getTime())) {
    throw new ValidationError('Invalid timestamp.');
  }

  return timestamp;
};

export const createSourceHash = (input: {
  fingerprintId: string;
  timestamp: Date;
  punchType: number;
  deviceId?: string | null;
}): string => {
  const payload = [
    input.fingerprintId,
    input.timestamp.toISOString(),
    String(input.punchType),
    normalizeText(input.deviceId) ?? '',
  ].join('|');

  return createHash('sha256').update(payload).digest('hex');
};

export class RawPunchesService {
  constructor(private readonly prisma: PrismaGateway) {}

  async ingestRawPunches(batchId: string, rows: RawPunchInput[]): Promise<IngestRawPunchesResult> {
    const batch = await this.prisma.uploadBatch.findUnique({
      where: { id: batchId },
    });

    if (!batch) {
      throw new ValidationError(`Upload batch "${batchId}" does not exist.`);
    }

    const seenHashes = new Set<string>();
    const result: IngestRawPunchesResult = {
      inserted: 0,
      duplicates: 0,
      duplicateRows: [],
      validRows: 0,
      errorRows: 0,
      unknownFingerprints: [],
      validationErrors: [],
    };

    for (const [index, row] of rows.entries()) {
      const rowNumber = index + 1;

      const fingerprintId = normalizeText(row.fingerprintId);
      if (!fingerprintId) {
        result.errorRows += 1;
        result.validationErrors.push({
          rowNumber,
          errorType: 'MISSING_REQUIRED_FIELD',
          message: 'Fingerprint ID is required.',
          rawData: row.rawData ?? null,
        });
        continue;
      }

      let timestamp: Date;
      try {
        timestamp = normalizeTimestamp(row.timestamp);
      } catch {
        result.errorRows += 1;
        result.validationErrors.push({
          rowNumber,
          fingerprintId,
          errorType: 'INVALID_TIMESTAMP',
          message: 'Timestamp is invalid.',
          rawData: row.rawData ?? null,
        });
        continue;
      }

      if (row.punchType !== 0 && row.punchType !== 1) {
        result.errorRows += 1;
        result.validationErrors.push({
          rowNumber,
          fingerprintId,
          errorType: 'INVALID_PUNCH_TYPE',
          message: 'Punch type must be 0 or 1.',
          rawData: row.rawData ?? null,
        });
        continue;
      }

      const sourceHash = createSourceHash({
        fingerprintId,
        timestamp,
        punchType: row.punchType,
        deviceId: row.deviceId,
      });

      if (seenHashes.has(sourceHash)) {
        result.duplicates += 1;
        result.duplicateRows.push({
          rowNumber,
          fingerprintId,
          sourceHash,
          rawData: row.rawData ?? {},
        });
        continue;
      }

      seenHashes.add(sourceHash);

      const existing = await this.prisma.rawPunch.findUnique({
        where: { sourceHash },
      });

      if (existing) {
        result.duplicates += 1;
        result.duplicateRows.push({
          rowNumber,
          fingerprintId,
          sourceHash,
          rawData: row.rawData ?? {},
        });
        continue;
      }

      await this.prisma.rawPunch.create({
        data: {
          batchId,
          fingerprintId,
          timestamp,
          punchType: row.punchType,
          deviceId: normalizeText(row.deviceId),
          sourceHash,
          isDuplicate: false,
          rawData: row.rawData ?? {},
        },
      });

      result.inserted += 1;
      result.validRows += 1;

      const employee = await this.prisma.employee.findUnique({
        where: { fingerprintId },
      });

      if (!employee) {
        const now = new Date();
        await this.prisma.unknownFingerprint.upsert?.({
          where: { fingerprintId },
          create: {
            fingerprintId,
            firstSeenAt: now,
            lastSeenAt: now,
            status: 'UNRESOLVED',
          },
          update: {
            lastSeenAt: now,
          },
        });

        if (!result.unknownFingerprints.includes(fingerprintId)) {
          result.unknownFingerprints.push(fingerprintId);
        }

        result.validationErrors.push({
          rowNumber,
          fingerprintId,
          errorType: 'UNKNOWN_FINGERPRINT',
          message: 'Fingerprint ID is not mapped to an employee.',
          rawData: row.rawData ?? null,
        });
      }
    }

    return result;
  }

  async listPunchesByBatch(batchId: string): Promise<RawPunchRecord[]> {
    return this.prisma.rawPunch.findMany({
      where: { batchId },
      orderBy: [{ timestamp: 'asc' }, { fingerprintId: 'asc' }],
    });
  }

  async getPunchBySourceHash(sourceHash: string): Promise<RawPunchRecord | null> {
    return this.prisma.rawPunch.findUnique({
      where: { sourceHash },
    });
  }
}
