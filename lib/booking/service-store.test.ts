import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// 不真的呼叫 LINE：記錄 push 內容以便斷言
const pushMock = vi.fn(async () => true);
vi.mock('@/lib/line/send', () => ({ push: pushMock, reply: vi.fn(async () => true) }));
const webPushMock = vi.fn(async () => ({ sent: 1, failed: 0, removed: 0 }));
vi.mock('@/lib/push/web-push', () => ({ sendToStaff: webPushMock, sendToUser: webPushMock, isWebPushConfigured: () => true }));

const { prisma } = await import('@/lib/db');
const { addDays, todayYmd } = await import('@/lib/booking/dates');
const { createBookingByStore } = await import('@/lib/booking/service');
const { searchCustomers } = await import('@/lib/admin/customers');

const FOLLOWER = `U${'0'.repeat(31)}a`;
const BLOCKED = `U${'0'.repeat(31)}b`;
const UNKNOWN = `U${'0'.repeat(31)}c`;
const IDS = [FOLLOWER, BLOCKED, UNKNOWN];

const input = {
  lineUserId: FOLLOWER,
  customerName: '陳小姐',
  phone: '0987654321',
  serviceTarget: 'self' as const,
  services: ['cut', 'color'] as ('cut' | 'color')[],
  designer: 'yoco' as const,
  date: addDays(todayYmd(), 2),
  startTime: '14:00',
  note: '電話預約',
};

async function cleanup() {
  // 後台設定頁或其他測試可能停用了初始的設計師／服務，先還原，測試才不會互相影響
  await prisma.designer.updateMany({ where: { code: { in: ['gavin', 'yoco'] } }, data: { isActive: true } });
  await prisma.service.updateMany({ where: { code: { in: ['wash', 'cut', 'color'] } }, data: { isActive: true } });
  await prisma.booking.deleteMany({ where: { lineUserId: { in: IDS } } });
  await prisma.customer.deleteMany({ where: { lineUserId: { in: IDS } } });
}

describe('店家代客建立預約（整合測試，使用本機資料庫）', () => {
  beforeAll(async () => {
    await cleanup();
    await prisma.customer.create({ data: { lineUserId: FOLLOWER, displayName: 'Mei Chen', isFollowing: true } });
    await prisma.customer.create({ data: { lineUserId: BLOCKED, displayName: 'Blocked', isFollowing: false } });
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });
  beforeEach(() => pushMock.mockClear());

  it('建立後直接 confirmed、記錄 store_created、推送 M4、更新顧客姓名電話', async () => {
    const r = await createBookingByStore(input, 'Uadmin');
    expect(r.created).toBe(true);
    expect(r.notified).toBe(true);
    expect(r.booking.status).toBe('confirmed');
    expect(r.booking.confirmedDate).toBe(input.date);
    expect(r.booking.confirmedStartTime).toBe('14:00');
    expect(r.booking.confirmedDesigner).toBe('yoco');
    expect(r.booking.designer).toBe('yoco');
    expect(r.booking.preferredDates).toEqual([input.date]);
    expect(r.booking.preferredSlots).toEqual(['14:00']);
    expect(r.booking.storeNote).toBe('電話預約');
    expect(r.booking.idempotencyKey.startsWith('store-')).toBe(true);

    const events = await prisma.bookingEvent.findMany({ where: { bookingId: r.booking.id } });
    expect(events.map((e) => e.action)).toEqual(['store_created']);
    expect(events[0].actor).toBe('store');
    expect(events[0].actorId).toBe('Uadmin');

    expect(pushMock).toHaveBeenCalledTimes(1);
    const [to, , meta] = pushMock.mock.calls[0] as unknown as [string, unknown, { template: string; bookingId: number }];
    expect(to).toBe(FOLLOWER);
    expect(meta.template).toBe('M4_confirmed');
    expect(meta.bookingId).toBe(r.booking.id);

    const customer = await prisma.customer.findUnique({ where: { lineUserId: FOLLOWER } });
    expect(customer?.lastName).toBe('陳小姐');
    expect(customer?.lastPhone).toBe('0987654321');
  });

  it('帶 Idempotency-Key 重送回同一筆，不重複推播', async () => {
    const a = await createBookingByStore(input, 'Uadmin', 'form-11111111');
    const b = await createBookingByStore(input, 'Uadmin', 'form-11111111');
    expect(a.created).toBe(true);
    expect(b.created).toBe(false);
    expect(b.booking.id).toBe(a.booking.id);
    expect(pushMock).toHaveBeenCalledTimes(1);
  });

  it('不受顧客自助預約「同時最多 2 筆」的限制', async () => {
    const open = await prisma.booking.count({ where: { lineUserId: FOLLOWER, status: 'confirmed' } });
    expect(open).toBeGreaterThanOrEqual(2);
    const r = await createBookingByStore(input, 'Uadmin');
    expect(r.created).toBe(true);
  });

  it('過去的日期、找不到顧客、已封鎖的顧客都被拒絕，且不推播', async () => {
    await expect(createBookingByStore({ ...input, date: addDays(todayYmd(), -1) }, 'Uadmin')).rejects.toThrow(/過去的日期/);
    await expect(createBookingByStore({ ...input, lineUserId: UNKNOWN }, 'Uadmin')).rejects.toThrow(/找不到這位顧客/);
    await expect(createBookingByStore({ ...input, lineUserId: BLOCKED }, 'Uadmin')).rejects.toThrow(/已封鎖/);
    expect(pushMock).not.toHaveBeenCalled();
  });

  it('可以不指定設計師：設計師欄位為 null，卡片顯示「不指定」', async () => {
    const r = await createBookingByStore({ ...input, designer: null }, 'Uadmin');
    expect(r.created).toBe(true);
    expect(r.booking.designer).toBeNull();
    expect(r.booking.confirmedDesigner).toBeNull();
    const [, messages] = pushMock.mock.calls[0] as unknown as [string, Array<{ altText: string }>];
    expect(messages[0].altText).toContain('不指定');
  });

  it('設計師或服務項目不在清單內時拒絕', async () => {
    await expect(createBookingByStore({ ...input, designer: 'nobody' }, 'Uadmin')).rejects.toThrow(/設計師不在清單內/);
    await expect(createBookingByStore({ ...input, services: ['perm'] }, 'Uadmin')).rejects.toThrow(/服務項目不在清單內/);
    expect(pushMock).not.toHaveBeenCalled();
  });

  it('搜尋顧客：LINE 名稱、上次姓名、電話都找得到；已封鎖者照樣列出', async () => {
    const byName = (await searchCustomers('mei')).map((c) => c.lineUserId);
    expect(byName).toContain(FOLLOWER);
    const byLast = (await searchCustomers('陳')).map((c) => c.lineUserId);
    expect(byLast).toContain(FOLLOWER);
    const byPhone = await searchCustomers('0987-654');
    expect(byPhone.map((c) => c.lineUserId)).toContain(FOLLOWER);
    expect(byPhone.every((c) => c.lastPhone.includes('0987654'))).toBe(true);
    const mei = byPhone.find((c) => c.lineUserId === FOLLOWER);
    expect(mei?.lastName).toBe('陳小姐');
    expect(mei?.bookingCount).toBeGreaterThanOrEqual(3);
    const all = await searchCustomers('');
    expect(all.find((c) => c.lineUserId === BLOCKED)?.isFollowing).toBe(false);
  });
});
