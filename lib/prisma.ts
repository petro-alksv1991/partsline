import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
const datasourceUrl = withPoolDefaults(process.env.DATABASE_URL);

function withPoolDefaults(databaseUrl?: string): string | undefined {
  if (!databaseUrl) return undefined;

  try {
    const url = new URL(databaseUrl);

    // In serverless-like environments many workers can exhaust DB connections quickly.
    if (!url.searchParams.has('connection_limit')) {
      url.searchParams.set('connection_limit', '1');
    }

    if (!url.searchParams.has('pool_timeout')) {
      url.searchParams.set('pool_timeout', '30');
    }

    return url.toString();
  } catch {
    // Keep original value if URL parsing fails (e.g. non-standard connection string).
    return databaseUrl;
  }
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasources: datasourceUrl ? { db: { url: datasourceUrl } } : undefined,
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;