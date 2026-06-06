import { PrismaClient } from '@prisma/client';
import type { PrismaGateway } from '@/modules/shared/prisma-gateway';

declare global {
  // eslint-disable-next-line no-var
  var prisma: PrismaClient | undefined;
}

export const prisma = (globalThis.prisma ?? new PrismaClient()) as unknown as PrismaGateway;
export const prismaGateway = prisma;

if (process.env.NODE_ENV !== 'production') {
  globalThis.prisma = prisma as unknown as PrismaClient;
}
