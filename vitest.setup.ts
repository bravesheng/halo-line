import { config as loadEnv } from 'dotenv';

// 整合測試用本機資料庫；LINE 相關的值只需存在，不會真的呼叫 LINE
// 用 ||= 而非 ??=：直接複製 .env.example 時空字串也會補上測試值
loadEnv({ path: ['.env.local', '.env'] });
process.env.DATABASE_URL ||= 'postgresql://halo:halo@localhost:5432/halo';
process.env.LINE_CHANNEL_SECRET ||= 'test';
process.env.LINE_CHANNEL_ACCESS_TOKEN ||= 'test';
process.env.LINE_LOGIN_CHANNEL_ID ||= '0000000000';
process.env.NEXT_PUBLIC_LIFF_ID_BOOK ||= '0000000000-aaaaaaaa';
process.env.NEXT_PUBLIC_LIFF_ID_ADMIN ||= '0000000000-bbbbbbbb';
process.env.ADMIN_LINE_USER_IDS ||= 'Uadmin';
process.env.APP_BASE_URL ||= 'http://localhost:3000';
process.env.CRON_SECRET ||= 'test-cron-secret-0123456789';
process.env.SESSION_SECRET ||= 'test-session-secret-0123456789';
