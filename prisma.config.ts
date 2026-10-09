import { config as loadEnv } from 'dotenv';
import { defineConfig } from 'prisma/config';

// Prisma CLI 不會自動讀 .env.local；Next.js 慣例把本機設定放在 .env.local
loadEnv({ path: ['.env.local', '.env'] });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // migration 需要直連字串。優先順序：
    // DIRECT_URL（自行設定）→ POSTGRES_URL（Vercel 的 Prisma Postgres 整合注入的直連字串）→ DATABASE_URL
    url: process.env.DIRECT_URL ?? process.env.POSTGRES_URL ?? process.env.DATABASE_URL ?? '',
  },
});
