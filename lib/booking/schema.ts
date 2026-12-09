import { z } from 'zod';
import { PROPOSAL_EXPIRES_MAX_MINUTES, PROPOSAL_EXPIRES_MINUTES, PROPOSAL_EXPIRES_MIN_MINUTES, SERVICE_TARGET_CODES } from '@/config/salon';
import { isYmd } from '@/lib/booking/dates';
import { isValidSlot } from '@/lib/booking/slots';

/** 台灣手機：09 開頭共 10 碼；允許輸入時帶 - 或空白 */
export function normalizePhone(input: string): string {
  return input.replace(/[\s-]/g, '');
}

/** LINE userId：U 開頭加 32 碼十六進位 */
export const LINE_USER_ID_RE = /^U[0-9a-f]{32}$/;

/**
 * 服務項目與設計師的 code 只檢查格式；是否在目前清單內（含停用）
 * 由 service 層對照資料庫檢查（lib/admin/catalog 的 assertActive*）。
 */
const servicesSchema = z
  .array(z.string({ error: '服務項目格式錯誤' }).trim().min(1, '服務項目格式錯誤').max(40, '服務項目格式錯誤'))
  .min(1, '請至少選擇一項服務')
  .max(20, '服務項目過多');
const designerSchema = z.string({ error: '請選擇設計師' }).trim().min(1, '請選擇設計師').max(40, '設計師格式錯誤');
const customerNameSchema = z.string().trim().min(1, '請填寫姓名').max(30, '姓名過長');
const phoneSchema = z
  .string()
  .transform(normalizePhone)
  .pipe(z.string().regex(/^09\d{8}$/, '手機號碼需為 09 開頭共 10 碼'));
const dateSchema = z.string().refine(isYmd, '日期格式錯誤');
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, '時間格式錯誤');

export const preferredOptionSchema = z.object({
  date: dateSchema,
  slots: z
    .array(z.string().refine(isValidSlot, '時段不在可選範圍'))
    .min(1, '請至少選擇一個時段')
    .max(17),
});
export type PreferredOption = z.infer<typeof preferredOptionSchema>;

export const bookingInputSchema = z.object({
  services: servicesSchema,
  designer: designerSchema,
  preferredOptions: z
    .array(preferredOptionSchema)
    .min(1, '請選擇希望日期')
    .max(2, '最多選擇兩個日期')
    .refine((opts) => new Set(opts.map((o) => o.date)).size === opts.length, '不可選擇重複的日期'),
  serviceTarget: z.enum(SERVICE_TARGET_CODES, { error: '請選擇服務對象' }),
  customerName: customerNameSchema,
  phone: phoneSchema,
  /** 顧客的特殊需求，選填 */
  customerNote: z.string().trim().max(200, '備註最多 200 字').optional(),
});

export type BookingInput = z.infer<typeof bookingInputSchema>;

export const confirmInputSchema = z.object({
  date: dateSchema,
  startTime: timeSchema,
  designer: designerSchema,
  note: z.string().trim().max(200).optional(),
});
export type ConfirmInput = z.infer<typeof confirmInputSchema>;

export const declineInputSchema = z.object({
  reason: z.string().trim().min(1, '請填寫原因').max(200),
});
export type DeclineInput = z.infer<typeof declineInputSchema>;

/** zod 錯誤轉成給使用者看的一句話 */
export function firstIssueMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? '資料格式錯誤';
}

export const proposeInputSchema = z.object({
  options: z
    .array(
      z.object({
        date: dateSchema,
        startTime: timeSchema,
        designer: designerSchema,
      }),
    )
    .min(1, '請至少提供一組時段')
    .max(3, '最多三組時段'),
  expiresInMinutes: z
    .number()
    .int()
    .min(PROPOSAL_EXPIRES_MIN_MINUTES, `回覆期限至少 ${PROPOSAL_EXPIRES_MIN_MINUTES} 分鐘`)
    .max(PROPOSAL_EXPIRES_MAX_MINUTES, '回覆期限最多 3 天')
    .default(PROPOSAL_EXPIRES_MINUTES),
});
export type ProposeInput = z.infer<typeof proposeInputSchema>;

/** 店家在後台代客建立預約：直接成立為已確認，日期、時間、設計師都必填 */
export const storeBookingInputSchema = z.object({
  lineUserId: z.string().regex(LINE_USER_ID_RE, 'LINE userId 格式錯誤'),
  customerName: customerNameSchema,
  phone: phoneSchema,
  serviceTarget: z.enum(SERVICE_TARGET_CODES, { error: '請選擇服務對象' }).default('self'),
  services: servicesSchema,
  designer: designerSchema,
  date: dateSchema,
  startTime: timeSchema,
  note: z.string().trim().max(200).optional(),
});
export type StoreBookingInput = z.infer<typeof storeBookingInputSchema>;
