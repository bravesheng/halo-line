import { describe, expect, it } from 'vitest';
import { bookingRequestMessage, isBookingKeyword, parseBookingRequest } from './keywords';

describe('keywords', () => {
  it('解析預約申請訊息', () => {
    expect(parseBookingRequest('預約申請 #1027')).toBe(1027);
    expect(parseBookingRequest('預約申請#1027')).toBe(1027);
    expect(parseBookingRequest(' 預約申請 1027 ')).toBe(1027);
    expect(parseBookingRequest(bookingRequestMessage(1001))).toBe(1001);
    expect(parseBookingRequest('預約申請 #abc')).toBeNull();
    expect(parseBookingRequest('預約')).toBeNull();
  });

  it('辨識預約關鍵字', () => {
    for (const t of ['預約', '我要預約', '線上預約', '預約剪髮', '我想預約！', ' 預約 ']) {
      expect(isBookingKeyword(t), t).toBe(true);
    }
    for (const t of ['預約申請 #1', '請問可以預約嗎', '取消預約', '你好']) {
      expect(isBookingKeyword(t), t).toBe(false);
    }
  });
});
