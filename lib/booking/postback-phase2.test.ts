import { describe, expect, it } from 'vitest';
import { isMyBookingsKeyword, isStoreInfoKeyword } from './keywords';
import { decodePostback, encodePostback } from './postback';

describe('Phase 2 postback 與關鍵字', () => {
  it('新增的動作可編解碼', () => {
    for (const a of ['cancel_yes', 'keep'] as const) {
      expect(decodePostback(encodePostback({ a, b: 1001 }))).toEqual({ a, b: 1001 });
    }
  });
  it('我的預約關鍵字', () => {
    for (const t of ['我的預約', '查詢預約', '取消預約', '取消', '我要取消！']) expect(isMyBookingsKeyword(t), t).toBe(true);
    for (const t of ['預約', '取消預約 #1001', '你好']) expect(isMyBookingsKeyword(t), t).toBe(false);
  });
  it('店家資訊關鍵字', () => {
    for (const t of ['店家資訊', '營業時間？', '地址']) expect(isStoreInfoKeyword(t), t).toBe(true);
    for (const t of ['預約', '我的預約']) expect(isStoreInfoKeyword(t), t).toBe(false);
  });
});
