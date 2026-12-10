import { describe, expect, it } from 'vitest';
import { bookingInputSchema, confirmInputSchema, firstIssueMessage, normalizePhone, storeBookingInputSchema } from './schema';

const valid = {
  services: ['wash', 'cut'],
  designer: 'gavin',
  preferredOptions: [{ date: '2026-10-20', slots: ['10:30', '11:00'] }],
  serviceTarget: 'self',
  customerName: ' 王小明 ',
  phone: '0912-345 678',
};

describe('bookingInputSchema', () => {
  it('正常資料通過並正規化（含單日與雙日配對）', () => {
    const r = bookingInputSchema.safeParse(valid);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.customerName).toBe('王小明');
      expect(r.data.phone).toBe('0912345678');
      expect(r.data.customerNote).toBeUndefined();
    }

    const two = bookingInputSchema.safeParse({
      ...valid,
      preferredOptions: [
        { date: '2026-12-12', slots: ['13:00', '13:30'] },
        { date: '2026-12-13', slots: ['10:30'] },
      ],
    });
    expect(two.success).toBe(true);
  });

  it('備註選填：去頭尾空白、最多 200 字', () => {
    const ok = bookingInputSchema.safeParse({ ...valid, customerNote: '  想修瀏海就好 ' });
    expect(ok.success).toBe(true);
    if (ok.success) expect(ok.data.customerNote).toBe('想修瀏海就好');
    const empty = bookingInputSchema.safeParse({ ...valid, customerNote: '   ' });
    expect(empty.success).toBe(true);
    if (empty.success) expect(empty.data.customerNote).toBe('');
    const long = bookingInputSchema.safeParse({ ...valid, customerNote: 'x'.repeat(201) });
    expect(long.success).toBe(false);
    if (!long.success) expect(firstIssueMessage(long.error)).toBe('備註最多 200 字');
  });

  it('錯誤資料給出中文訊息', () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ ...valid, services: [] }, '請至少選擇一項服務'],
      [{ ...valid, services: [''] }, '服務項目格式錯誤'],
      [{ ...valid, designer: '' }, '請選擇設計師'],
      [{ ...valid, designer: null }, '請選擇設計師'],
      [{ ...valid, preferredOptions: [] }, '請選擇希望日期'],
      [{ ...valid, preferredOptions: [{ date: '2026-13-01', slots: ['10:30'] }] }, '日期格式錯誤'],
      [
        {
          ...valid,
          preferredOptions: [
            { date: '2026-10-20', slots: ['10:30'] },
            { date: '2026-10-21', slots: ['11:00'] },
            { date: '2026-10-22', slots: ['14:00'] },
          ],
        },
        '最多選擇兩個日期',
      ],
      [
        {
          ...valid,
          preferredOptions: [
            { date: '2026-10-20', slots: ['10:30'] },
            { date: '2026-10-20', slots: ['14:00'] },
          ],
        },
        '不可選擇重複的日期',
      ],
      [{ ...valid, preferredOptions: [{ date: '2026-10-20', slots: [] }] }, '請至少選擇一個時段'],
      [{ ...valid, preferredOptions: [{ date: '2026-10-20', slots: ['10:45'] }] }, '時段不在可選範圍'],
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

  it('confirmInputSchema：設計師必填；是否在清單內由 service 層對照資料庫', () => {
    expect(confirmInputSchema.safeParse({ date: '2026-10-20', startTime: '14:00', designer: 'gavin' }).success).toBe(true);
    expect(confirmInputSchema.safeParse({ date: '2026-10-20', startTime: '14:00', designer: 'nobody' }).success).toBe(true);
    const r = confirmInputSchema.safeParse({ date: '2026-10-20', startTime: '14:00', designer: '' });
    expect(r.success).toBe(false);
    if (!r.success) expect(firstIssueMessage(r.error)).toBe('請選擇設計師');
    expect(confirmInputSchema.safeParse({ date: '2026-10-20', startTime: '24:00', designer: 'gavin' }).success).toBe(false);
  });
});

describe('storeBookingInputSchema（店家代客建立）', () => {
  const valid = {
    lineUserId: `U${'a'.repeat(32)}`,
    customerName: ' 陳小姐 ',
    phone: '0987-654 321',
    services: ['cut'],
    designer: 'yoco',
    date: '2026-10-20',
    startTime: '14:00',
  };

  it('正常資料通過；服務對象預設本人、姓名電話正規化', () => {
    const r = storeBookingInputSchema.safeParse(valid);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.serviceTarget).toBe('self');
      expect(r.data.customerName).toBe('陳小姐');
      expect(r.data.phone).toBe('0987654321');
      expect(r.data.note).toBeUndefined();
    }
  });

  it('設計師必填，不接受 null', () => {
    const r = storeBookingInputSchema.safeParse({ ...valid, designer: null });
    expect(r.success).toBe(false);
    if (!r.success) expect(firstIssueMessage(r.error)).toBe('請選擇設計師');
  });

  it('錯誤資料給出中文訊息', () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ ...valid, lineUserId: 'abc' }, 'LINE userId 格式錯誤'],
      [{ ...valid, services: [] }, '請至少選擇一項服務'],
      [{ ...valid, designer: '' }, '請選擇設計師'],
      [{ ...valid, date: '2026-02-30' }, '日期格式錯誤'],
      [{ ...valid, startTime: '25:00' }, '時間格式錯誤'],
      [{ ...valid, startTime: '9:30' }, '時間格式錯誤'],
      [{ ...valid, phone: '02-1234-5678' }, '手機號碼需為 09 開頭共 10 碼'],
      [{ ...valid, note: 'x'.repeat(201) }, ''],
    ];
    for (const [input, msg] of cases) {
      const r = storeBookingInputSchema.safeParse(input);
      expect(r.success, JSON.stringify(input)).toBe(false);
      if (!r.success && msg) expect(firstIssueMessage(r.error)).toBe(msg);
    }
  });
});
