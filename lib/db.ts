import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/lib/generated/prisma/client';
import { getEnv } from '@/lib/env';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/**
 * 執行期用的連線字串。Vercel 的 Prisma Postgres 整合會注入 DATABASE_URL（標準 postgres:// TCP 字串）。
 * prisma+postgres:// 是 Accelerate 專用格式，node-postgres 無法使用，這裡會明確拒絕。
 */
export function runtimeDatabaseUrl(): string {
  const url = getEnv().DATABASE_URL;
  if (!/^postgres(ql)?:\/\//.test(url)) {
    throw new Error('DATABASE_URL 必須是 postgres:// 或 postgresql:// 開頭的 TCP 連線字串');
  }
  return url;
}

/** 連線字串的主機名稱，供健康檢查顯示（不含帳密） */
export function databaseHost(): string {
  try {
    return new URL(runtimeDatabaseUrl()).hostname;
  } catch {
    return 'unknown';
  }
}

function getClient(): PrismaClient {
  if (!globalForPrisma.prisma) {
    // Prisma Postgres 免費方案每個資料庫只有 10 條直連，serverless 每個實例的連線池要小
    const adapter = new PrismaPg({ connectionString: runtimeDatabaseUrl(), max: 3 });
    globalForPrisma.prisma = new PrismaClient({ adapter });
  }
  return globalForPrisma.prisma;
}

/**
 * 第一次存取屬性時才建立連線，避免 build 階段（靜態分析 GET route）就要求環境變數。
 * 用法與一般 PrismaClient 相同：prisma.booking.findMany(...)
 */
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(client) : value;
  },
});

/** Prisma unique 衝突（P2002） */
export function isUniqueViolation(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: string }).code === 'P2002';
}
