import { describe, expect, it } from 'vitest';
import { customerCancelledPayload, newBookingPayload, testPayload } from './payloads';

const b = {
  id: 1031,
  customerName: '王小明',
  phone: '0912345678',
  services: ['wash', 'cut'],
  designer: null,
  preferredDates: ['2026-10-19', '2026-10-20'],
  confirmedDate: null,
  confirmedStartTime: null,
  confirmedDesigner: null,
};

describe('web push payloads', () => {
  it('新預約', () => {
    const p = newBookingPayload(b);
    expect(p.title).toBe('新預約申請 #1031');
    expect(p.body).toContain('王小明');
    expect(p.body).toContain('洗髮、剪髮');
    expect(p.url).toBe('/admin/bookings/1031');
    expect(p.tag).toBe('booking-1031');
  });
  it('顧客取消（已確認的預約）', () => {
    const p = customerCancelledPayload({ ...b, confirmedDate: '2026-10-19', confirmedStartTime: '11:30' });
    expect(p.body).toContain('原定 10/19（一） 11:30');
  });
  it('測試通知', () => {
    expect(testPayload('Vincent').body).toContain('Vincent');
  });
});
