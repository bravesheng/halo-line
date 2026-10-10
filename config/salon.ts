/**
 * 店家與預約規則設定。
 * 改這個檔案後重新部署即可，不需要後台設定頁。
 */

export const STORE = {
  name: '哈囉沙龍 HALO HAIR SALON',
  shortName: '哈囉沙龍',
  lineBasicId: '@xud1008h',
  address: '新北市蘆洲區重陽一街17號1F',
  mapUrl: 'https://maps.app.goo.gl/n75WY9w68H2Nv3ov9',
  /** 卡片上顯示的預約電話，手機在前 */
  phones: ['0903-141-633', '02-8285-7626'],
  hoursText: '10:30–19:00（週三、週四公休）',
  /**
   * M1 入口卡片的橫幅圖。目前暫用 LINE 頭像 CDN 網址，
   * 上線前請把 Logo／主視覺放到 public/brand/ 並改成完整網址（需 HTTPS、JPEG 或 PNG）。
   */
  heroImageUrl:
    'https://profile.line-scdn.net/0h2_Ur9lvXbXBoC0O4nOYSJ1ROYx0fJWs4EGQkExgCO0cWOi8iUWVyRhpZMBVDOypzAD8hEEsLZBRN/preview',
  /** M4 預約成功卡片的注意事項，上線前替換 */
  notes: ['請提前 5 分鐘到店', '如需更改或取消，請來電告知'],
} as const;

export const SERVICES = [
  { code: 'wash', label: '洗髮' },
  { code: 'cut', label: '剪髮' },
  { code: 'color', label: '染髮' },
  { code: 'treatment', label: '護髮' },
  { code: 'scalp', label: '頭皮護理' },
] as const;
export type ServiceCode = (typeof SERVICES)[number]['code'];
export const SERVICE_CODES = SERVICES.map((s) => s.code) as [ServiceCode, ...ServiceCode[]];

export const DESIGNERS = [
  { code: 'gavin', label: 'Gavin' },
  { code: 'yoco', label: 'Yoco' },
] as const;
export type DesignerCode = (typeof DESIGNERS)[number]['code'];
export const DESIGNER_CODES = DESIGNERS.map((d) => d.code) as [DesignerCode, ...DesignerCode[]];
/** 表單上「不指定」的顯示文字；資料庫以 null 表示 */
export const DESIGNER_ANY_LABEL = '不指定';

export const SERVICE_TARGETS = [
  { code: 'self', label: '本人' },
  { code: 'family', label: '家人' },
  { code: 'friend', label: '朋友' },
] as const;
export type ServiceTargetCode = (typeof SERVICE_TARGETS)[number]['code'];
export const SERVICE_TARGET_CODES = SERVICE_TARGETS.map((t) => t.code) as [
  ServiceTargetCode,
  ...ServiceTargetCode[],
];

/** 希望時段：10:30 起至 18:30，每半小時一段，共 17 段 */
export const SLOT_START = '10:30';
export const SLOT_END = '18:30';
export const SLOT_STEP_MIN = 30;

/** 希望日期：明天起 3 週內 */
export const BOOKING_WINDOW_DAYS = 21;
/** 固定公休：週三、週四（0 = 週日） */
export const CLOSED_WEEKDAYS: readonly number[] = [3, 4];
export const TIMEZONE = 'Asia/Taipei';

/** 同一顧客同時未結案的預約上限 */
export const MAX_OPEN_BOOKINGS_PER_CUSTOMER = 2;
/** 替代時段最多幾組、顧客回覆期限 */
export const PROPOSAL_MAX_OPTIONS = 3;
export const PROPOSAL_EXPIRES_HOURS = 24;
/** 隔日提醒的發送時間（台北時間整點），需與 vercel.json 的 cron 一致 */
export const REMINDER_HOUR_TAIPEI = 18;

/** 省額度的開關 */
export const NOTIFY = {
  /** 店家通知改走 Web Push；設為 true 可暫時恢復 LINE 推播給店家（計入額度） */
  storeViaLine: false,
  /** 顧客點選替代時段後，是否通知店家 */
  storeOnCustomerPick: true,
  /** 是否發送隔日提醒（顧客端 LINE 推播） */
  reminder: true,
} as const;
/** 當月 Push 用量達此數字時提醒店長（免費方案 200 則） */
export const QUOTA_WARN_THRESHOLD = 160;

export function labelOf<T extends { code: string; label: string }>(
  list: readonly T[],
  code: string | null | undefined,
  fallback = '',
): string {
  return list.find((x) => x.code === code)?.label ?? fallback;
}
