import { describe, expect, it } from 'vitest';
import { customerCancelledPayload, newBookingPayload, testPayload } from './payloads';

const catalog = {
  categories: [{ id: 1, label: '洗剪', sortOrder: 1, isActive: true }],
  services: [
    { id: 1, code: 'wash', label: '洗髮', durationMinutes: null, sortOrder: 1, isActive: true, categoryId: 1 },
    { id: 2, code: 'cut', label: '剪髮', durationMinutes: null, sortOrder: 2, isActive: true, categoryId: 1 },
  ],
  designers: [{ id: 1, code: 'gavin', label: 'Gavin', sortOrder: 1, isActive: true }],
};

const b = {
  id: 1031,
  customerName: '王小明',
  phone: '0912345678',
  services: ['wash', 'cut'],
  designer: 'gavin',
  preferredDates: ['2026-10-19', '2026-10-20'],
  confirmedDate: null,
  confirmedStartTime: null,
  confirmedDesigner: null,
};

describe('web push payloads', () => {
  it('新預約', () => {
    const p = newBookingPayload(b, catalog);
    expect(p.title).toBe('新預約申請 #1031');
    expect(p.body).toContain('王小明');
    expect(p.body).toContain('洗髮、剪髮');
    expect(p.body).toContain('Gavin');
    expect(newBookingPayload({ ...b, designer: null }, catalog).body).toContain('—');
    expect(p.url).toBe('/admin/bookings/1031');
    expect(p.tag).toBe('booking-1031');
  });
  it('顧客取消（已確認的預約）', () => {
    const p = customerCancelledPayload({ ...b, confirmedDate: '2026-10-19', confirmedStartTime: '11:30' }, catalog);
    expect(p.body).toContain('原定 10/19（一） 11:30');
  });
  it('清單裡沒有的 code 直接顯示 code，不會變成空白', () => {
    expect(newBookingPayload({ ...b, services: ['perm'] }, catalog).body).toContain('perm');
  });
  it('測試通知', () => {
    expect(testPayload('Vincent').body).toContain('Vincent');
  });
});
