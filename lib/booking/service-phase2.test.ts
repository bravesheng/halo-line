import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const pushMock = vi.fn(async () => true);
vi.mock('@/lib/line/send', () => ({ push: pushMock, reply: vi.fn(async () => true) }));
const webPushMock = vi.fn(async () => ({ sent: 1, failed: 0, removed: 0 }));
vi.mock('@/lib/push/web-push', () => ({ sendToStaff: webPushMock, sendToUser: webPushMock, isWebPushConfigured: () => true }));

const { prisma } = await import('@/lib/db');
const { availableDates } = await import('@/lib/booking/dates');
const service = await import('@/lib/booking/service');

const USER = { userId: 'Utest00000000000000000000000000002', name: '測試顧客二' };
const dates = availableDates();
const input = {
  services: ['color'] as 'color'[],
  designer: 'gavin' as const,
  preferredDates: [dates[0]],
  preferredSlots: ['14:00'],
  serviceTarget: 'friend' as const,
  customerName: '李小華',
  phone: '0988000111',
};

async function cleanup() {
  // 後台設定頁或其他測試可能停用了初始的設計師／服務，先還原，測試才不會互相影響
  await prisma.designer.updateMany({ where: { code: { in: ['gavin', 'yoco'] } }, data: { isActive: true } });
  await prisma.service.updateMany({ where: { code: { in: ['wash', 'cut', 'color'] } }, data: { isActive: true } });
  await prisma.booking.deleteMany({ where: { lineUserId: USER.userId } });
  await prisma.customer.deleteMany({ where: { lineUserId: USER.userId } });
}

describe('Phase 2：替代時段、顧客回覆、取消', () => {
  beforeAll(cleanup);
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });
  beforeEach(() => {
    pushMock.mockClear();
    webPushMock.mockClear();
  });

  it('提出替代時段 → 顧客點選其一即確認，其餘作廢，店家收到通知', async () => {
    const { booking } = await service.createBooking(USER, input, 'p2-key-aaaaaaaa');
    const proposed = await service.proposeAlternatives(
      booking.id,
      { options: [{ date: dates[1], startTime: '15:00', designer: 'yoco' }, { date: dates[2], startTime: '10:30', designer: 'gavin' }], expiresInMinutes: 1440 },
      'Uadmin',
    );
    expect(proposed.status).toBe('proposed');
    expect(proposed.proposalExpiresAt).toBeTruthy();
    expect(pushMock).toHaveBeenCalledTimes(1); // M5 給顧客
    expect((pushMock.mock.calls[0] as unknown as [string])[0]).toBe(USER.userId);

    const bad = await service.customerPick(booking.id, USER.userId, 9);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.reason).toBe('bad_option');

    const other = await service.customerPick(booking.id, 'Usomeoneelse', 2);
    expect(other.ok).toBe(false);

    const picked = await service.customerPick(booking.id, USER.userId, 2);
    expect(picked.ok).toBe(true);
    if (picked.ok) {
      expect(picked.booking.status).toBe('confirmed');
      expect(picked.booking.confirmedDate).toBe(dates[2]);
      expect(picked.booking.confirmedStartTime).toBe('10:30');
      expect(picked.booking.confirmedDesigner).toBe('gavin');
    }
    const proposals = await prisma.bookingProposal.findMany({ where: { bookingId: booking.id }, orderBy: { seq: 'asc' } });
    expect(proposals.map((p) => p.status)).toEqual(['void', 'chosen']);

    const again = await service.customerPick(booking.id, USER.userId, 1);
    expect(again.ok).toBe(false);
    if (!again.ok) expect(again.reason).toBe('wrong_status');
    // 店家通知（顧客已選時段）走 Web Push；LINE 只推給顧客（M5）
    expect(webPushMock).toHaveBeenCalledWith(expect.objectContaining({ title: `顧客已確認替代時段 #${booking.id}` }), 'W11_store_picked');
    expect(pushMock).toHaveBeenCalledTimes(1);
    await service.customerCancel(booking.id, USER.userId);
  });

  it('顧客表示都不方便 → customer_rejected，店家可再提或婉拒', async () => {
    const { booking } = await service.createBooking(USER, input, 'p2-key-bbbbbbbb');
    await service.proposeAlternatives(booking.id, { options: [{ date: dates[1], startTime: '15:00', designer: 'yoco' }], expiresInMinutes: 1440 }, 'Uadmin');
    const r = await service.customerReject(booking.id, USER.userId);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.booking.status).toBe('customer_rejected');
    const re = await service.proposeAlternatives(booking.id, { options: [{ date: dates[3], startTime: '16:00', designer: 'gavin' }], expiresInMinutes: 60 }, 'Uadmin');
    expect(re.status).toBe('proposed');
    const declined = await service.declineBooking(booking.id, '近期排滿', 'Uadmin');
    expect(declined.status).toBe('declined');
  });

  it('逾期提案 → expired，排程會拿到編號', async () => {
    const { booking } = await service.createBooking(USER, input, 'p2-key-cccccccc');
    await service.proposeAlternatives(booking.id, { options: [{ date: dates[1], startTime: '15:00', designer: 'yoco' }], expiresInMinutes: 60 }, 'Uadmin');
    await prisma.booking.update({ where: { id: booking.id }, data: { proposalExpiresAt: new Date(Date.now() - 1000) } });
    const ids = await service.expireDueProposalIds();
    expect(ids).toContain(booking.id);
    const late = await service.customerPick(booking.id, USER.userId, 1);
    expect(late.ok).toBe(false);
    if (!late.ok) expect(late.reason).toBe('wrong_status');
    await service.cancelBookingByStore(booking.id, undefined, 'Uadmin');
  });

  it('顧客自助取消：進行中與已確認可取消，已取消的不能再取消', async () => {
    const { booking } = await service.createBooking(USER, input, 'p2-key-dddddddd');
    const mine = await service.listCustomerBookings(USER.userId);
    expect(mine.some((b) => b.id === booking.id)).toBe(true);
    const r = await service.customerCancel(booking.id, USER.userId);
    expect(r.ok).toBe(true);
    const r2 = await service.customerCancel(booking.id, USER.userId);
    expect(r2.ok).toBe(false);
    const events = await prisma.bookingEvent.findMany({ where: { bookingId: booking.id }, orderBy: { id: 'asc' } });
    expect(events.map((e) => e.action)).toEqual(['submitted', 'customer_cancelled']);
    expect(pushMock).not.toHaveBeenCalled(); // 取消不再 LINE 推播店家
    expect(webPushMock).toHaveBeenCalledWith(expect.objectContaining({ title: `顧客取消了預約 #${booking.id}` }), 'W11_store_cancelled');
  });

  it('過去日期不能當替代時段', async () => {
    const { booking } = await service.createBooking(USER, input, 'p2-key-eeeeeeee');
    await expect(
      service.proposeAlternatives(booking.id, { options: [{ date: '2020-01-01', startTime: '10:30', designer: 'gavin' }], expiresInMinutes: 1440 }, 'Uadmin'),
    ).rejects.toThrow(/過去/);
    await service.customerCancel(booking.id, USER.userId);
  });
});
