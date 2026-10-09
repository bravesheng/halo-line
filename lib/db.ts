import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/lib/generated/prisma/client';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient; prismaCtor?: unknown };

/**
 * 執行期用的連線字串。Vercel 的 Prisma Postgres 整合會注入 DATABASE_URL（標準 postgres:// TCP 字串）。
 * prisma+postgres:// 是 Accelerate 專用格式，node-postgres 無法使用，這裡會明確拒絕。
 */
export function runtimeDatabaseUrl(): string {
  // 只依賴 DATABASE_URL，不經過 getEnv()：健康檢查與 migration 不應因 LINE 變數未設定而失敗
  const url = process.env.DATABASE_URL ?? '';
  if (!url) throw new Error('缺少環境變數 DATABASE_URL');
  if (!/^postgres(ql)?:\/\//.test(url)) {
    throw new Error('DATABASE_URL 必須是 postgres:// 或 postgresql:// 開頭的 TCP 連線字串');
  }
  // node-postgres 目前把 sslmode=require 視為 verify-full 並印出警告；明確寫成 verify-full 行為相同且不再警告
  return url.replace(/([?&])sslmode=require(&|$)/, '$1sslmode=verify-full$2');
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
  // 開發時 prisma generate 之後產生的 client 會換成新模組；舊的快取實例沒有新模型，必須重建
  if (globalForPrisma.prisma && globalForPrisma.prismaCtor !== PrismaClient) {
    void globalForPrisma.prisma.$disconnect().catch(() => undefined);
    globalForPrisma.prisma = undefined;
  }
  if (!globalForPrisma.prisma) {
    globalForPrisma.prismaCtor = PrismaClient;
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
