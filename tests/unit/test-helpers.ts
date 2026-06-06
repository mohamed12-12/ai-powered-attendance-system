import { vi, type Mock } from 'vitest';
import type { PrismaGateway } from '../../src/modules/shared/prisma-gateway';

type MockDelegate = {
  create: Mock;
  update: Mock;
  findUnique: Mock;
  findMany: Mock;
  upsert: Mock;
  createMany: Mock;
};

type PrismaMockGateway = {
  $transaction: Mock;
  user: MockDelegate;
  department: MockDelegate;
  device: MockDelegate;
  employee: MockDelegate;
  employeeFingerprintMapping: MockDelegate;
  uploadBatch: MockDelegate;
  rawPunch: MockDelegate;
  dailyAttendance: MockDelegate;
  processingRun: MockDelegate;
  processingError: MockDelegate;
  attendanceAdjustment: MockDelegate;
  auditLog: MockDelegate;
  holiday: MockDelegate;
  systemSetting: MockDelegate;
  unknownFingerprint: MockDelegate;
  uploadRowError: MockDelegate;
};

const makeDelegate = (overrides?: Partial<MockDelegate>): MockDelegate => ({
  create: vi.fn(),
  update: vi.fn(),
  findUnique: vi.fn(),
  findMany: vi.fn(),
  upsert: vi.fn(),
  createMany: vi.fn().mockResolvedValue({ count: 0 }),
  ...(overrides ?? {}),
});

export const createPrismaMock = (overrides: Partial<PrismaGateway> = {}): PrismaMockGateway => {
  const mock: Partial<PrismaMockGateway> = {};

  mock.$transaction =
    (overrides.$transaction as Mock | undefined) ??
    vi.fn(async (fn: (prisma: PrismaGateway) => Promise<unknown>) => fn(mock as unknown as PrismaGateway));
  mock.user = makeDelegate(overrides.user as Partial<MockDelegate> | undefined);
  mock.department = makeDelegate(overrides.department as Partial<MockDelegate> | undefined);
  mock.device = makeDelegate(overrides.device as Partial<MockDelegate> | undefined);
  mock.employee = makeDelegate(overrides.employee as Partial<MockDelegate> | undefined);
  mock.employeeFingerprintMapping = makeDelegate(
    overrides.employeeFingerprintMapping as Partial<MockDelegate> | undefined,
  );
  mock.uploadBatch = makeDelegate(overrides.uploadBatch as Partial<MockDelegate> | undefined);
  mock.rawPunch = makeDelegate(overrides.rawPunch as Partial<MockDelegate> | undefined);
  mock.dailyAttendance = makeDelegate(overrides.dailyAttendance as Partial<MockDelegate> | undefined);
  mock.processingRun = makeDelegate(overrides.processingRun as Partial<MockDelegate> | undefined);
  mock.processingError = makeDelegate(overrides.processingError as Partial<MockDelegate> | undefined);
  mock.attendanceAdjustment = makeDelegate(
    overrides.attendanceAdjustment as Partial<MockDelegate> | undefined,
  );
  mock.auditLog = makeDelegate(overrides.auditLog as Partial<MockDelegate> | undefined);
  mock.holiday = makeDelegate(overrides.holiday as Partial<MockDelegate> | undefined);
  mock.systemSetting = makeDelegate(overrides.systemSetting as Partial<MockDelegate> | undefined);
  mock.unknownFingerprint = makeDelegate(overrides.unknownFingerprint as Partial<MockDelegate> | undefined);
  mock.uploadRowError = makeDelegate(overrides.uploadRowError as Partial<MockDelegate> | undefined);

  return mock as PrismaMockGateway;
};
