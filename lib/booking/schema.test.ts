import { describe, expect, it } from 'vitest';
import { bookingInputSchema, confirmInputSchema, firstIssueMessage, normalizePhone } from './schema';

const valid = {
  services: ['wash', 'cut'],
  designer: null,
  preferredDates: ['2026-10-20'],
  preferredSlots: ['10:30', '11:00'],
  serviceTarget: 'self',
  customerName: ' 王小明 ',
  phone: '0912-345 678',
};

describe('bookingInputSchema', () => {
  it('正常資料通過並正規化', () => {
    const r = bookingInputSchema.safeParse(valid);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.customerName).toBe('王小明');
      expect(r.data.phone).toBe('0912345678');
    }
  });

  it('錯誤資料給出中文訊息', () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ ...valid, services: [] }, '請至少選擇一項服務'],
      [{ ...valid, services: ['perm'] }, ''],
      [{ ...valid, preferredDates: ['2026-13-01'] }, '日期格式錯誤'],
      [{ ...valid, preferredSlots: ['10:45'] }, '時段不在可選範圍'],
      [{ ...valid, phone: '0212345678' }, '手機號碼需為 09 開頭共 10 碼'],
      [{ ...valid, customerName: '' }, '請填寫姓名'],
    ];
    for (const [input, msg] of cases) {
      const r = bookingInputSchema.safeParse(input);
      expect(r.success, JSON.stringify(input)).toBe(false);
      if (!r.success && msg) expect(firstIssueMessage(r.error)).toBe(msg);
    }
  });

  it('normalizePhone 去掉分隔符號', () => {
    expect(normalizePhone('0903-141-633')).toBe('0903141633');
  });

  it('confirmInputSchema', () => {
    expect(confirmInputSchema.safeParse({ date: '2026-10-20', startTime: '14:00', designer: 'gavin' }).success).toBe(true);
    expect(confirmInputSchema.safeParse({ date: '2026-10-20', startTime: '14:00', designer: 'nobody' }).success).toBe(false);
  });
});
