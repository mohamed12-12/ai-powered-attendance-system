import type { PrismaGateway } from '../shared/prisma-gateway';
import type { NormalizedUploadRow, RowValidationIssue } from './uploads.types';
import { normalizeCell, parseTimestampCairoLocal } from './upload-parser.utils';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const parsePunchType = (value: string | null): 0 | 1 | null => {
  if (value === null) {
    return null;
  }

  const parsed = Number(value);
  if (parsed !== 0 && parsed !== 1) {
    return null;
  }

  return parsed;
};

const parseTimestamp = (value: string | null): Date | null => {
  if (value === null) {
    return null;
  }

  return parseTimestampCairoLocal(value);
};

export class RowValidationService {
  constructor(private readonly prisma: PrismaGateway) {}

  async validateRows(
    rows: Array<{ rowNumber: number; values: Record<string, string | null> }>,
  ): Promise<{ validRows: NormalizedUploadRow[]; rowErrors: RowValidationIssue[] }> {
    const validRows: NormalizedUploadRow[] = [];
    const rowErrors: RowValidationIssue[] = [];

    for (const row of rows) {
      const fingerprintId = await this.resolveFingerprintId(row.values);
      const timestamp = parseTimestamp(row.values.timestamp ?? null);
      const punchType = parsePunchType(row.values.punch_type ?? null);

      if (!fingerprintId) {
        rowErrors.push({
          rowNumber: row.rowNumber,
          errorType: 'MISSING_REQUIRED_FIELD',
          message: 'A fingerprint_id or employee_id value is required.',
          rawData: this.toRawData(row.values, row.rowNumber),
        });
        continue;
      }

      if (!timestamp) {
        rowErrors.push({
          rowNumber: row.rowNumber,
          fingerprintId,
          errorType: 'INVALID_TIMESTAMP',
          message: 'timestamp is invalid.',
          rawData: this.toRawData(row.values, row.rowNumber),
        });
        continue;
      }

      if (punchType === null) {
        rowErrors.push({
          rowNumber: row.rowNumber,
          fingerprintId,
          errorType: 'INVALID_PUNCH_TYPE',
          message: 'punch_type must be 0 or 1.',
          rawData: this.toRawData(row.values, row.rowNumber),
        });
        continue;
      }

      const deviceId = await this.resolveDeviceId(row.values.device_id ?? null);

      validRows.push({
        rowNumber: row.rowNumber,
        fingerprintId,
        timestamp,
        punchType,
        deviceId,
        rawData: this.toRawData(row.values, row.rowNumber),
      });
    }

    return { validRows, rowErrors };
  }

  private async resolveFingerprintId(values: Record<string, string | null>): Promise<string | null> {
    const explicitFingerprintId = normalizeCell(values.fingerprint_id ?? null);
    const employeeId = normalizeCell(values.employee_id ?? null);

    if (explicitFingerprintId && employeeId) {
      const employee = await this.prisma.employee.findUnique({
        where: { id: employeeId },
      });

      if (!employee || !employee.fingerprintId) {
        return null;
      }

      if (employee.fingerprintId !== explicitFingerprintId) {
        return null;
      }

      return explicitFingerprintId;
    }

    if (explicitFingerprintId) {
      return explicitFingerprintId;
    }

    if (!employeeId) {
      return null;
    }

    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
    });

    return employee?.fingerprintId ?? null;
  }

  private async resolveDeviceId(deviceIdentifier: string | null): Promise<string | null> {
    const normalized = normalizeCell(deviceIdentifier);
    if (!normalized) {
      return null;
    }

    const byCode = await this.prisma.device.findUnique({
      where: { deviceCode: normalized },
    });

    if (byCode) {
      return byCode.id;
    }

    if (!UUID_PATTERN.test(normalized)) {
      return null;
    }

    const byId = await this.prisma.device.findUnique({
      where: { id: normalized },
    });

    return byId?.id ?? null;
  }

  private toRawData(values: Record<string, string | null>, rowNumber: number): Record<string, unknown> {
    return {
      ...values,
      row_number: rowNumber,
      fingerprint_id: values.fingerprint_id ?? null,
      employee_id: values.employee_id ?? null,
      device_id: values.device_id ?? null,
      punch_type: values.punch_type ?? null,
      verify_type: values.verify_type ?? null,
      reserved: values.reserved ?? null,
    };
  }
}
