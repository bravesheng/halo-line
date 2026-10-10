import { z } from 'zod';

/**
 * 環境變數分組驗證：每個功能只要求自己需要的變數，
 * 例如 Webhook 驗簽只需要 LINE_CHANNEL_SECRET，不會因 LIFF 的值尚未設定而失敗。
 */
const lineSchema = z.object({
  LINE_CHANNEL_SECRET: z.string().min(1),
  LINE_CHANNEL_ACCESS_TOKEN: z.string().min(1),
});
const loginSchema = z.object({
  LINE_LOGIN_CHANNEL_ID: z.string().min(1),
  NEXT_PUBLIC_LIFF_ID_BOOK: z.string().min(1),
  NEXT_PUBLIC_LIFF_ID_ADMIN: z.string().min(1),
});
const appSchema = z.object({
  /** 可登入後台的 LINE userId，逗號分隔 */
  ADMIN_LINE_USER_IDS: z.string().default(''),
  /** 收「新預約申請」推播的 userId，逗號分隔；未設定時等於 ADMIN_LINE_USER_IDS */
  NOTIFY_LINE_USER_IDS: z.string().default(''),
  APP_BASE_URL: z.url(),
  CRON_SECRET: z.string().min(16),
  SESSION_SECRET: z.string().min(16),
});

type LineEnv = z.infer<typeof lineSchema>;
type LoginEnv = z.infer<typeof loginSchema>;
type AppEnv = z.infer<typeof appSchema>;

function load<T>(schema: z.ZodType<T>, cache: { value?: T }): T {
  if (cache.value === undefined) {
    const result = schema.safeParse(process.env);
    if (!result.success) {
      const missing = result.error.issues.map((i) => i.path.join('.')).join(', ');
      throw new Error(`環境變數缺少或格式錯誤：${missing}`);
    }
    cache.value = result.data;
  }
  return cache.value;
}

const lineCache: { value?: LineEnv } = {};
const loginCache: { value?: LoginEnv } = {};
const appCache: { value?: AppEnv } = {};

/** Messaging API channel：Webhook 驗簽與發送訊息 */
export function getLineEnv(): LineEnv {
  return load(lineSchema, lineCache);
}

/** LINE Login channel 與 LIFF app */
export function getLoginEnv(): LoginEnv {
  return load(loginSchema, loginCache);
}

/** 應用程式本身的設定 */
export function getAppEnv(): AppEnv {
  return load(appSchema, appCache);
}

function splitIds(value: string): string[] {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 可登入後台的帳號 */
export function adminUserIds(): string[] {
  return splitIds(getAppEnv().ADMIN_LINE_USER_IDS);
}

/** 收店家通知的帳號；未另外設定時就是全部管理員 */
export function notifyUserIds(): string[] {
  const ids = splitIds(getAppEnv().NOTIFY_LINE_USER_IDS);
  return ids.length > 0 ? ids : adminUserIds();
}

export function liffUrl(kind: 'book' | 'admin', path = ''): string {
  const env = getLoginEnv();
  const id = kind === 'book' ? env.NEXT_PUBLIC_LIFF_ID_BOOK : env.NEXT_PUBLIC_LIFF_ID_ADMIN;
  return `https://liff.line.me/${id}${path}`;
}

const pushSchema = z.object({
  NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY: z.string().min(1),
  WEB_PUSH_PRIVATE_KEY: z.string().min(1),
  WEB_PUSH_SUBJECT: z.string().min(1),
});
type PushEnv = z.infer<typeof pushSchema>;
const pushCache: { value?: PushEnv | null } = {};

/** Web Push（店家通知）設定；未設定時回 null，通知會被略過並記錄警告 */
export function getPushEnv(): PushEnv | null {
  if (pushCache.value === undefined) {
    const r = pushSchema.safeParse(process.env);
    pushCache.value = r.success ? r.data : null;
  }
  return pushCache.value;
}
