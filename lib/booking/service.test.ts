import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// 不真的呼叫 LINE：記錄 push 內容以便斷言
const pushMock = vi.fn(async () => true);
vi.mock('@/lib/line/send', () => ({ push: pushMock, reply: vi.fn(async () => true) }));
const webPushMock = vi.fn(async () => ({ sent: 1, failed: 0, removed: 0 }));
vi.mock('@/lib/push/web-push', () => ({ sendToStaff: webPushMock, sendToUser: webPushMock, isWebPushConfigured: () => true }));

const { prisma } = await import('@/lib/db');
const { ensureTestCatalog } = await import('@/lib/booking/test-catalog');
const { availableDates } = await import('@/lib/booking/dates');
const service = await import('@/lib/booking/service');

const USER = { userId: 'Utest00000000000000000000000000001', name: '測試顧客' };
const dates = availableDates();
const input = {
  services: ['wash', 'cut'] as ('wash' | 'cut')[],
  designer: 'gavin',
  preferredOptions: [
    { date: dates[1], slots: ['15:00'] },
    { date: dates[0], slots: ['11:00', '10:30'] },
  ],
  serviceTarget: 'self' as const,
  customerName: '王小明',
  phone: '0912345678',
  customerNote: '想修瀏海就好',
};

async function cleanup() {
  await ensureTestCatalog();
  await prisma.booking.deleteMany({ where: { lineUserId: USER.userId } });
  await prisma.customer.deleteMany({ where: { lineUserId: USER.userId } });
}

describe('booking service (整合測試，使用本機資料庫)', () => {
  beforeAll(cleanup);
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });
  beforeEach(() => pushMock.mockClear());

  it('建立預約：排序日期、合併時段、Idempotency-Key 重送回同一筆', async () => {
    const a = await service.createBooking(USER, input, 'key-aaaaaaaa');
    expect(a.created).toBe(true);
    expect(a.booking.id).toBeGreaterThanOrEqual(1001);
    expect(a.booking.preferredDates).toEqual([dates[0], dates[1]]);
    expect(a.booking.preferredSlots).toEqual(['10:30', '11:00', '15:00']);
    expect(a.booking.preferredOptions).toEqual([
      { date: dates[0], slots: ['10:30', '11:00'] },
      { date: dates[1], slots: ['15:00'] },
    ]);
    expect(a.booking.status).toBe('submitted');
    expect(a.booking.customerNote).toBe('想修瀏海就好');

    const b = await service.createBooking(USER, input, 'key-aaaaaaaa');
    expect(b.created).toBe(false);
    expect(b.booking.id).toBe(a.booking.id);

    const customer = await prisma.customer.findUnique({ where: { lineUserId: USER.userId } });
    expect(customer?.lastPhone).toBe('0912345678');
  });

  it('幫家人／朋友預約時不覆蓋「上次填的姓名電話」', async () => {
    await service.createBooking(USER, input, 'key-aaaaaaaa'); // 本人：王小明 / 0912345678
    const fam = await service.createBooking(
      USER,
      { ...input, serviceTarget: 'family', customerName: '王媽媽', phone: '0988777666' },
      'key-family01',
    );
    expect(fam.booking.customerName).toBe('王媽媽');
    const customer = await prisma.customer.findUnique({ where: { lineUserId: USER.userId } });
    expect(customer?.lastName).toBe('王小明');
    expect(customer?.lastPhone).toBe('0912345678');
    // 不影響後面「未結案上限」的測試
    await prisma.booking.delete({ where: { id: fam.booking.id } });
  });

  it('不在可預約範圍的日期被拒絕', async () => {
    await expect(
      service.createBooking(USER, { ...input, preferredOptions: [{ date: '2020-01-01', slots: ['10:30'] }] }, 'key-bbbbbbbb'),
    ).rejects.toThrow(/不在可預約範圍/);
  });

  it('服務項目或設計師不在清單內時拒絕', async () => {
    await expect(service.createBooking(USER, { ...input, services: ['perm'] }, 'key-eeeeeeee')).rejects.toThrow(/服務項目不在清單內/);
    await expect(service.createBooking(USER, { ...input, designer: 'nobody' }, 'key-ffffffff')).rejects.toThrow(/設計師不在清單內/);
  });

  it('未結案預約達上限時拒絕', async () => {
    await service.createBooking(USER, input, 'key-cccccccc');
    await expect(service.createBooking(USER, input, 'key-dddddddd')).rejects.toThrow(/進行中的預約/);
  });

  it('店家通知走 Web Push，不再 LINE 推播給店長', async () => {
    const { booking } = await service.createBooking(USER, input, 'key-aaaaaaaa');
    webPushMock.mockClear();
    await service.notifyStoreNewBooking(booking);
    expect(webPushMock).toHaveBeenCalledTimes(1);
    const [payload, template] = webPushMock.mock.calls[0] as unknown as [{ title: string; url: string }, string];
    expect(payload.title).toBe(`新預約申請 #${booking.id}`);
    expect(payload.url).toBe(`/admin/bookings/${booking.id}`);
    expect(template).toBe('W3_store_new');
    expect(pushMock).not.toHaveBeenCalled();
  });

  it('摘要補送只送一次', async () => {
    const { booking } = await service.createBooking(USER, input, 'key-aaaaaaaa');
    expect(await service.sendSummaryFallback(booking.id, USER.userId)).toBe('sent');
    expect(await service.sendSummaryFallback(booking.id, USER.userId)).toBe('already');
    await expect(service.sendSummaryFallback(booking.id, 'Uother')).rejects.toThrow(/找不到/);
  });

  it('確認預約：狀態改為 confirmed、推播顧客、重複確認被擋', async () => {
    const { booking } = await service.createBooking(USER, input, 'key-aaaaaaaa');
    const confirmed = await service.confirmBooking(
      booking.id,
      { date: dates[0], startTime: '14:00', designer: 'gavin', note: '老客人' },
      'Uadmin',
    );
    expect(confirmed.status).toBe('confirmed');
    expect(confirmed.confirmedStartTime).toBe('14:00');
    expect(pushMock).toHaveBeenCalledTimes(1);
    expect((pushMock.mock.calls[0] as unknown as [string])[0]).toBe(USER.userId);
    await expect(
      service.confirmBooking(booking.id, { date: dates[0], startTime: '14:00', designer: 'gavin' }, 'Uadmin'),
    ).rejects.toThrow(/無法確認/);
    const events = await prisma.bookingEvent.findMany({ where: { bookingId: booking.id } });
    expect(events.map((e) => e.action)).toEqual(['submitted', 'confirmed']);
  });

  it('婉拒與取消', async () => {
    const other = await service.createBooking(USER, input, 'key-cccccccc');
    const declined = await service.declineBooking(other.booking.id, '當天排滿', 'Uadmin');
    expect(declined.status).toBe('declined');
    expect(declined.declineReason).toBe('當天排滿');

    const confirmedList = await service.listBookings('upcoming');
    expect(confirmedList.some((b) => b.lineUserId === USER.userId)).toBe(true);
    const target = confirmedList.find((b) => b.lineUserId === USER.userId)!;
    const cancelled = await service.cancelBookingByStore(target.id, undefined, 'Uadmin');
    expect(cancelled.status).toBe('cancelled');
    expect(pushMock).toHaveBeenCalledTimes(2);
  });

  it('逾期提案轉為 expired', async () => {
    const { booking } = await service.createBooking(USER, input, 'key-eeeeeeee');
    await prisma.booking.update({
      where: { id: booking.id },
      data: { status: 'proposed', proposalExpiresAt: new Date(Date.now() - 1000) },
    });
    expect(await service.expireDueProposals()).toBe(1);
    const after = await prisma.booking.findUnique({ where: { id: booking.id } });
    expect(after?.status).toBe('expired');
  });
});
