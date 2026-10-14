import { z } from 'zod';
import { DESIGNER_CODES, SERVICE_CODES, SERVICE_TARGET_CODES } from '@/config/salon';
import { isYmd } from '@/lib/booking/dates';
import { isValidSlot } from '@/lib/booking/slots';

/** 台灣手機：09 開頭共 10 碼；允許輸入時帶 - 或空白 */
export function normalizePhone(input: string): string {
  return input.replace(/[\s-]/g, '');
}

/** LINE userId：U 開頭加 32 碼十六進位 */
export const LINE_USER_ID_RE = /^U[0-9a-f]{32}$/;

const servicesSchema = z
  .array(z.enum(SERVICE_CODES, { error: '服務項目不在清單內' }))
  .min(1, '請至少選擇一項服務')
  .max(SERVICE_CODES.length);
const customerNameSchema = z.string().trim().min(1, '請填寫姓名').max(30, '姓名過長');
const phoneSchema = z
  .string()
  .transform(normalizePhone)
  .pipe(z.string().regex(/^09\d{8}$/, '手機號碼需為 09 開頭共 10 碼'));

export const bookingInputSchema = z.object({
  services: servicesSchema,
  designer: z.enum(DESIGNER_CODES, { error: '請選擇設計師' }).nullable(),
  preferredDates: z
    .array(z.string().refine(isYmd, '日期格式錯誤'))
    .min(1, '請至少選擇一個日期')
    .max(21),
  preferredSlots: z
    .array(z.string().refine(isValidSlot, '時段不在可選範圍'))
    .min(1, '請至少選擇一個時段')
    .max(17),
  serviceTarget: z.enum(SERVICE_TARGET_CODES, { error: '請選擇服務對象' }),
  customerName: customerNameSchema,
  phone: phoneSchema,
});

export type BookingInput = z.infer<typeof bookingInputSchema>;

export const confirmInputSchema = z.object({
  date: z.string().refine(isYmd, '日期格式錯誤'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, '時間格式錯誤'),
  designer: z.enum(DESIGNER_CODES, { error: '請選擇設計師' }),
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
        date: z.string().refine(isYmd, '日期格式錯誤'),
        startTime: z.string().regex(/^\d{2}:\d{2}$/, '時間格式錯誤'),
        designer: z.enum(DESIGNER_CODES, { error: '請選擇設計師' }),
      }),
    )
    .min(1, '請至少提供一組時段')
    .max(3, '最多三組時段'),
  expiresInHours: z.number().int().min(1).max(168).default(24),
});
export type ProposeInput = z.infer<typeof proposeInputSchema>;

/** 店家在後台代客建立預約：直接成立為已確認，所以日期、時間、設計師都必填 */
export const storeBookingInputSchema = z.object({
  lineUserId: z.string().regex(LINE_USER_ID_RE, 'LINE userId 格式錯誤'),
  customerName: customerNameSchema,
  phone: phoneSchema,
  serviceTarget: z.enum(SERVICE_TARGET_CODES, { error: '請選擇服務對象' }).default('self'),
  services: servicesSchema,
  designer: z.enum(DESIGNER_CODES, { error: '請選擇設計師' }),
  date: z.string().refine(isYmd, '日期格式錯誤'),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, '時間格式錯誤'),
  note: z.string().trim().max(200).optional(),
});
export type StoreBookingInput = z.infer<typeof storeBookingInputSchema>;
