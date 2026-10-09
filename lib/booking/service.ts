import { MAX_OPEN_BOOKINGS_PER_CUSTOMER } from '@/config/salon';
import { availableDates, todayYmd } from '@/lib/booking/dates';
import type { BookingInput, ConfirmInput } from '@/lib/booking/schema';
import { normalizeSlots } from '@/lib/booking/slots';
import { isUniqueViolation, prisma } from '@/lib/db';
import { notifyTargets } from '@/lib/admin/staff';
import { liffUrl } from '@/lib/env';
import type { Booking, BookingStatus } from '@/lib/generated/prisma/client';
import { HttpError } from '@/lib/http';
import {
  buildConfirmedFlex,
  buildDeclinedFlex,
  buildStoreNewBookingFlex,
  buildSummaryFlex,
} from '@/lib/line/flex/booking';
import type { LiffIdentity } from '@/lib/line/id-token';
import { push } from '@/lib/line/send';

/** 店家仍可處理（確認／婉拒／提替代時段）的狀態 */
export const OPEN_STATUSES: BookingStatus[] = ['submitted', 'proposed', 'customer_rejected', 'expired'];
/** 需要店家動作的狀態（等待顧客回覆的 proposed 不算） */
export const PENDING_STATUSES: BookingStatus[] = ['submitted', 'customer_rejected', 'expired'];

export async function createBooking(
  user: LiffIdentity,
  input: BookingInput,
  idempotencyKey: string,
): Promise<{ booking: Booking; created: boolean }> {
  const allowed = new Set(availableDates());
  const dates = [...new Set(input.preferredDates)].sort();
  const bad = dates.filter((d) => !allowed.has(d));
  if (bad.length > 0) {
    throw new HttpError(400, `日期 ${bad.join('、')} 不在可預約範圍（明天起三週內，週三、週四公休）`);
  }
  const slots = normalizeSlots(input.preferredSlots);
  if (slots.length === 0) throw new HttpError(400, '請至少選擇一個時段');

  const customer = await prisma.customer.upsert({
    where: { lineUserId: user.userId },
    create: {
      lineUserId: user.userId,
      displayName: user.name,
      pictureUrl: user.picture,
      lastName: input.customerName,
      lastPhone: input.phone,
    },
    update: {
      displayName: user.name,
      pictureUrl: user.picture,
      lastName: input.customerName,
      lastPhone: input.phone,
      isFollowing: true,
    },
  });

  const idemWhere = { lineUserId_idempotencyKey: { lineUserId: user.userId, idempotencyKey } };
  const existing = await prisma.booking.findUnique({ where: idemWhere });
  if (existing) return { booking: existing, created: false };

  const openCount = await prisma.booking.count({
    where: {
      lineUserId: user.userId,
      OR: [{ status: { in: OPEN_STATUSES } }, { status: 'confirmed', confirmedDate: { gte: todayYmd() } }],
    },
  });
  if (openCount >= MAX_OPEN_BOOKINGS_PER_CUSTOMER) {
    throw new HttpError(409, `您已有 ${openCount} 筆進行中的預約，請等店家處理完成，或來電更改。`);
  }

  try {
    const booking = await prisma.booking.create({
      data: {
        customerId: customer.id,
        lineUserId: user.userId,
        idempotencyKey,
        customerName: input.customerName,
        phone: input.phone,
        serviceTarget: input.serviceTarget,
        services: input.services,
        designer: input.designer,
        preferredDates: dates,
        preferredSlots: slots,
        events: { create: { actor: 'customer', actorId: user.userId, action: 'submitted' } },
      },
    });
    return { booking, created: true };
  } catch (e) {
    if (isUniqueViolation(e)) {
      const again = await prisma.booking.findUnique({ where: idemWhere });
      if (again) return { booking: again, created: false };
    }
    throw e;
  }
}

/** M3：Push 給收通知的店家人員（環境變數設定 ∪ 後台加入且開啟通知的人員） */
export async function notifyStoreNewBooking(booking: Booking): Promise<void> {
  const message = buildStoreNewBookingFlex(booking, liffUrl('admin', `/bookings/${booking.id}`));
  for (const adminId of await notifyTargets()) {
    await push(adminId, [message], { template: 'M3_store_new', bookingId: booking.id });
  }
}

export async function findBookingForUser(id: number, userId: string): Promise<Booking | null> {
  return prisma.booking.findFirst({ where: { id, lineUserId: userId } });
}

export async function markChatMessageReceived(id: number): Promise<void> {
  await prisma.booking.updateMany({
    where: { id, chatMessageReceivedAt: null },
    data: { chatMessageReceivedAt: new Date(), summarySentAt: new Date() },
  });
}

/** M7：LIFF 回報 sendMessages 失敗時補送摘要 */
export async function sendSummaryFallback(id: number, userId: string): Promise<'sent' | 'already' | 'failed'> {
  const booking = await findBookingForUser(id, userId);
  if (!booking) throw new HttpError(404, '找不到預約');
  if (booking.chatMessageReceivedAt || booking.summarySentAt) return 'already';
  const ok = await push(userId, [buildSummaryFlex(booking)], { template: 'M7_summary_fallback', bookingId: id });
  if (!ok) return 'failed';
  await prisma.booking.update({ where: { id }, data: { summarySentAt: new Date() } });
  return 'sent';
}

export async function confirmBooking(id: number, input: ConfirmInput, actorId: string): Promise<Booking> {
  const updated = await prisma.booking.updateMany({
    where: { id, status: { in: OPEN_STATUSES } },
    data: {
      status: 'confirmed',
      confirmedDate: input.date,
      confirmedStartTime: input.startTime,
      confirmedDesigner: input.designer,
      storeNote: input.note ?? null,
    },
  });
  if (updated.count === 0) throw new HttpError(409, '這筆預約目前的狀態無法確認，可能已處理過');
  await prisma.$transaction([
    prisma.bookingProposal.updateMany({ where: { bookingId: id, status: 'open' }, data: { status: 'void' } }),
    prisma.bookingEvent.create({
      data: {
        bookingId: id,
        actor: 'store',
        actorId,
        action: 'confirmed',
        payload: { date: input.date, startTime: input.startTime, designer: input.designer, note: input.note ?? null },
      },
    }),
  ]);
  const booking = await prisma.booking.findUniqueOrThrow({ where: { id } });
  await push(
    booking.lineUserId,
    [
      buildConfirmedFlex({
        id: booking.id,
        confirmedDate: input.date,
        confirmedStartTime: input.startTime,
        confirmedDesigner: input.designer,
        services: booking.services,
        customerName: booking.customerName,
      }),
    ],
    { template: 'M4_confirmed', bookingId: id },
  );
  return booking;
}

export async function declineBooking(id: number, reason: string, actorId: string): Promise<Booking> {
  const updated = await prisma.booking.updateMany({
    where: { id, status: { in: OPEN_STATUSES } },
    data: { status: 'declined', declineReason: reason },
  });
  if (updated.count === 0) throw new HttpError(409, '這筆預約目前的狀態無法婉拒，可能已處理過');
  await prisma.$transaction([
    prisma.bookingProposal.updateMany({ where: { bookingId: id, status: 'open' }, data: { status: 'void' } }),
    prisma.bookingEvent.create({ data: { bookingId: id, actor: 'store', actorId, action: 'declined', payload: { reason } } }),
  ]);
  const booking = await prisma.booking.findUniqueOrThrow({ where: { id } });
  await push(booking.lineUserId, [buildDeclinedFlex({ id, kind: 'declined', reason, rebookUrl: liffUrl('book') })], {
    template: 'M6_declined',
    bookingId: id,
  });
  return booking;
}

export async function cancelBookingByStore(id: number, reason: string | undefined, actorId: string): Promise<Booking> {
  const updated = await prisma.booking.updateMany({
    where: { id, status: { in: [...OPEN_STATUSES, 'confirmed'] } },
    data: { status: 'cancelled', declineReason: reason ?? null },
  });
  if (updated.count === 0) throw new HttpError(409, '這筆預約目前的狀態無法取消');
  await prisma.$transaction([
    prisma.bookingProposal.updateMany({ where: { bookingId: id, status: 'open' }, data: { status: 'void' } }),
    prisma.bookingEvent.create({
      data: { bookingId: id, actor: 'store', actorId, action: 'cancelled', payload: { reason: reason ?? null } },
    }),
  ]);
  const booking = await prisma.booking.findUniqueOrThrow({ where: { id } });
  await push(booking.lineUserId, [buildDeclinedFlex({ id, kind: 'cancelled', reason, rebookUrl: liffUrl('book') })], {
    template: 'M6_cancelled',
    bookingId: id,
  });
  return booking;
}

/** 替代時段逾期：proposed → expired（顧客 postback 與後台讀取時都會呼叫） */
export async function expireDueProposals(now: Date = new Date()): Promise<number> {
  const due = await prisma.booking.findMany({
    where: { status: 'proposed', proposalExpiresAt: { lt: now } },
    select: { id: true },
  });
  for (const { id } of due) {
    await prisma.$transaction([
      prisma.booking.updateMany({ where: { id, status: 'proposed' }, data: { status: 'expired' } }),
      prisma.bookingProposal.updateMany({ where: { bookingId: id, status: 'open' }, data: { status: 'void' } }),
      prisma.bookingEvent.create({ data: { bookingId: id, actor: 'system', action: 'proposal_expired' } }),
    ]);
  }
  return due.length;
}

export type AdminListView = 'pending' | 'waiting' | 'upcoming' | 'recent';

export async function listBookings(view: AdminListView) {
  await expireDueProposals();
  const include = { customer: { select: { displayName: true, pictureUrl: true } } };
  switch (view) {
    case 'pending':
      return prisma.booking.findMany({ where: { status: { in: PENDING_STATUSES } }, orderBy: { createdAt: 'asc' }, include });
    case 'waiting':
      return prisma.booking.findMany({ where: { status: 'proposed' }, orderBy: { proposalExpiresAt: 'asc' }, include });
    case 'upcoming':
      return prisma.booking.findMany({
        where: { status: 'confirmed', confirmedDate: { gte: todayYmd() } },
        orderBy: [{ confirmedDate: 'asc' }, { confirmedStartTime: 'asc' }],
        include,
      });
    case 'recent':
      return prisma.booking.findMany({ orderBy: { createdAt: 'desc' }, take: 50, include });
  }
}

export async function getBookingDetail(id: number) {
  await expireDueProposals();
  const booking = await prisma.booking.findUnique({
    where: { id },
    include: {
      customer: { select: { displayName: true, pictureUrl: true, isFollowing: true } },
      proposals: { orderBy: { seq: 'asc' } },
      events: { orderBy: { createdAt: 'asc' } },
    },
  });
  if (!booking) throw new HttpError(404, '找不到預約');
  const history = await prisma.booking.count({ where: { lineUserId: booking.lineUserId, id: { not: id } } });
  return { ...booking, customerHistoryCount: history };
}
