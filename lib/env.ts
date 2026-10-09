import { z } from 'zod';

const schema = z.object({
  LINE_CHANNEL_SECRET: z.string().min(1),
  LINE_CHANNEL_ACCESS_TOKEN: z.string().min(1),
  LINE_LOGIN_CHANNEL_ID: z.string().min(1),
  ADMIN_LINE_USER_IDS: z.string().default(''),
  APP_BASE_URL: z.url(),
  CRON_SECRET: z.string().min(16),
  SESSION_SECRET: z.string().min(16),
  DATABASE_URL: z.string().min(1),
  NEXT_PUBLIC_LIFF_ID_BOOK: z.string().min(1),
  NEXT_PUBLIC_LIFF_ID_ADMIN: z.string().min(1),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** 第一次使用時才驗證，避免 build 階段缺環境變數就失敗 */
export function getEnv(): Env {
  if (!cached) {
    const result = schema.safeParse(process.env);
    if (!result.success) {
      const missing = result.error.issues.map((i) => i.path.join('.')).join(', ');
      throw new Error(`環境變數缺少或格式錯誤：${missing}`);
    }
    cached = result.data;
  }
  return cached;
}

export function adminUserIds(): string[] {
  return getEnv()
    .ADMIN_LINE_USER_IDS.split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function liffUrl(kind: 'book' | 'admin', path = ''): string {
  const env = getEnv();
  const id = kind === 'book' ? env.NEXT_PUBLIC_LIFF_ID_BOOK : env.NEXT_PUBLIC_LIFF_ID_ADMIN;
  return `https://liff.line.me/${id}${path}`;
}
