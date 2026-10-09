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
    // migration 用直連字串（Neon 的 DIRECT_URL）；本機兩者相同
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? '',
  },
});
