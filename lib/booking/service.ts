import { MAX_OPEN_BOOKINGS_PER_CUSTOMER } from '@/config/salon';
import { availableDates, todayYmd } from '@/lib/booking/dates';
import type { BookingInput, ConfirmInput } from '@/lib/booking/schema';
import { normalizeSlots } from '@/lib/booking/slots';
import { isUniqueViolation, prisma } from '@/lib/db';
import { notifyTargets } from '@/lib/admin/staff';
import { NOTIFY as NOTIFY_CFG } from '@/config/salon';
import { liffUrl } from '@/lib/env';
import {
  customerCancelledPayload,
  customerPickedPayload,
  customerRejectedPayload,
  newBookingPayload,
  proposalExpiredPayload,
} from '@/lib/push/payloads';
import { sendToStaff } from '@/lib/push/web-push';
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

/** 店家通知：Web Push 給所有人員的裝置；NOTIFY.storeViaLine 開啟時才另外 LINE 推播（計入額度） */
export async function notifyStoreNewBooking(booking: Booking): Promise<void> {
  await sendToStaff(newBookingPayload(booking), 'W3_store_new');
  if (NOTIFY_CFG.storeViaLine) {
    const message = buildStoreNewBookingFlex(booking, liffUrl('admin', `/bookings/${booking.id}`));
    for (const adminId of await notifyTargets()) {
      await push(adminId, [message], { template: 'M3_store_new', bookingId: booking.id });
    }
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
  return (await expireDueProposalIds(now)).length;
}

/** 同上，回傳被標為逾期的預約編號（供排程通知店家） */
export async function expireDueProposalIds(now: Date = new Date()): Promise<number[]> {
  const due = await prisma.booking.findMany({
    where: { status: 'proposed', proposalExpiresAt: { lt: now } },
    select: { id: true },
  });
  const expired: number[] = [];
  for (const { id } of due) {
    const r = await prisma.booking.updateMany({ where: { id, status: 'proposed' }, data: { status: 'expired' } });
    if (r.count === 0) continue;
    await prisma.$transaction([
      prisma.bookingProposal.updateMany({ where: { bookingId: id, status: 'open' }, data: { status: 'void' } }),
      prisma.bookingEvent.create({ data: { bookingId: id, actor: 'system', action: 'proposal_expired' } }),
    ]);
    expired.push(id);
  }
  return expired;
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

// ---------------------------------------------------------------------------
// Phase 2：替代時段、顧客回覆、顧客取消、我的預約
// ---------------------------------------------------------------------------

import { NOTIFY, PROPOSAL_MAX_OPTIONS } from '@/config/salon';
import { formatDateZh } from '@/lib/booking/dates';
import { designerLabel, serviceLabels } from '@/lib/booking/format';
import type { ProposeInput } from '@/lib/booking/schema';
import { buildProposalFlex, buildStoreEventFlex } from '@/lib/line/flex/booking';
import { COLORS } from '@/lib/line/flex/parts';

/** 顧客動作後通知店家（Push，可用 NOTIFY.storeOnCustomerPick 關閉「已選時段」那一種） */
export async function notifyStoreEvent(
  bookingId: number,
  kind: 'picked' | 'rejected' | 'cancelled',
  detail: string,
): Promise<void> {
  if (kind === 'picked' && !NOTIFY.storeOnCustomerPick) return;
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (booking) {
    const payload = { picked: customerPickedPayload, rejected: customerRejectedPayload, cancelled: customerCancelledPayload }[kind](booking);
    await sendToStaff(payload, `W11_store_${kind}`);
  }
  if (!NOTIFY_CFG.storeViaLine) return;
  const title = { picked: '顧客已確認替代時段', rejected: '顧客表示提供的時段都不方便', cancelled: '顧客取消了預約' }[kind];
  const color = { picked: COLORS.ok, rejected: COLORS.warn, cancelled: COLORS.danger }[kind];
  const message = buildStoreEventFlex({ id: bookingId, title, detail, color, adminUrl: liffUrl('admin', `/bookings/${bookingId}`) });
  for (const adminId of await notifyTargets()) {
    await push(adminId, [message], { template: `M11_store_${kind}`, bookingId });
  }
}

/** 店家提出 1～3 組替代時段：舊提案作廢、狀態改 proposed、Push M5 給顧客 */
export async function proposeAlternatives(id: number, input: ProposeInput, actorId: string): Promise<Booking> {
  const today = todayYmd();
  const options = input.options.slice(0, PROPOSAL_MAX_OPTIONS);
  if (options.some((o) => o.date < today)) throw new HttpError(400, '替代時段不能是過去的日期');
  const expiresAt = new Date(Date.now() + input.expiresInHours * 3600 * 1000);

  const updated = await prisma.booking.updateMany({
    where: { id, status: { in: OPEN_STATUSES } },
    data: { status: 'proposed', proposalExpiresAt: expiresAt },
  });
  if (updated.count === 0) throw new HttpError(409, '這筆預約目前的狀態無法提出替代時段');
  await prisma.$transaction([
    prisma.bookingProposal.updateMany({ where: { bookingId: id, status: 'open' }, data: { status: 'void' } }),
    prisma.bookingProposal.deleteMany({ where: { bookingId: id, status: 'void' } }),
    prisma.bookingProposal.createMany({
      data: options.map((o, i) => ({ bookingId: id, seq: i + 1, date: o.date, startTime: o.startTime, designer: o.designer })),
    }),
    prisma.bookingEvent.create({
      data: { bookingId: id, actor: 'store', actorId, action: 'proposed', payload: { options, expiresAt: expiresAt.toISOString() } },
    }),
  ]);
  const booking = await prisma.booking.findUniqueOrThrow({ where: { id } });
  await push(
    booking.lineUserId,
    [buildProposalFlex({ id, services: booking.services, options: options.map((o, i) => ({ seq: i + 1, ...o })), expiresAt })],
    { template: 'M5_proposal', bookingId: id },
  );
  return booking;
}

export type CustomerActionResult =
  | { ok: true; booking: Booking }
  | { ok: false; reason: 'not_found' | 'wrong_status' | 'expired' | 'bad_option'; booking: Booking | null };

/** 顧客點選替代時段 → 直接確認 */
export async function customerPick(id: number, userId: string, seq: number): Promise<CustomerActionResult> {
  await expireDueProposals();
  const booking = await findBookingForUser(id, userId);
  if (!booking) return { ok: false, reason: 'not_found', booking: null };
  if (booking.status !== 'proposed') return { ok: false, reason: 'wrong_status', booking };
  if (booking.proposalExpiresAt && booking.proposalExpiresAt < new Date()) return { ok: false, reason: 'expired', booking };
  const option = await prisma.bookingProposal.findFirst({ where: { bookingId: id, seq, status: 'open' } });
  if (!option) return { ok: false, reason: 'bad_option', booking };

  const updated = await prisma.booking.updateMany({
    where: { id, status: 'proposed' },
    data: {
      status: 'confirmed',
      confirmedDate: option.date,
      confirmedStartTime: option.startTime,
      confirmedDesigner: option.designer,
    },
  });
  if (updated.count === 0) return { ok: false, reason: 'wrong_status', booking };
  await prisma.$transaction([
    prisma.bookingProposal.update({ where: { id: option.id }, data: { status: 'chosen' } }),
    prisma.bookingProposal.updateMany({ where: { bookingId: id, status: 'open' }, data: { status: 'void' } }),
    prisma.bookingEvent.create({ data: { bookingId: id, actor: 'customer', actorId: userId, action: 'customer_picked', payload: { seq } } }),
  ]);
  const after = await prisma.booking.findUniqueOrThrow({ where: { id } });
  await notifyStoreEvent(id, 'picked', `${after.customerName}：${formatDateZh(option.date)} ${option.startTime} ${designerLabel(option.designer)}`);
  return { ok: true, booking: after };
}

/** 顧客表示替代時段都不方便 */
export async function customerReject(id: number, userId: string): Promise<CustomerActionResult> {
  const booking = await findBookingForUser(id, userId);
  if (!booking) return { ok: false, reason: 'not_found', booking: null };
  const updated = await prisma.booking.updateMany({ where: { id, status: 'proposed' }, data: { status: 'customer_rejected' } });
  if (updated.count === 0) return { ok: false, reason: 'wrong_status', booking };
  await prisma.$transaction([
    prisma.bookingProposal.updateMany({ where: { bookingId: id, status: 'open' }, data: { status: 'void' } }),
    prisma.bookingEvent.create({ data: { bookingId: id, actor: 'customer', actorId: userId, action: 'customer_rejected' } }),
  ]);
  const after = await prisma.booking.findUniqueOrThrow({ where: { id } });
  await notifyStoreEvent(id, 'rejected', `${after.customerName}（${after.phone}）希望 ${after.preferredDates.map((d) => formatDateZh(d)).join('、')}，請再安排或來電聯繫`);
  return { ok: true, booking: after };
}

const CUSTOMER_CANCELLABLE: BookingStatus[] = [...OPEN_STATUSES, 'confirmed'];

/** 顧客自助取消 */
export async function customerCancel(id: number, userId: string): Promise<CustomerActionResult> {
  const booking = await findBookingForUser(id, userId);
  if (!booking) return { ok: false, reason: 'not_found', booking: null };
  const updated = await prisma.booking.updateMany({ where: { id, status: { in: CUSTOMER_CANCELLABLE } }, data: { status: 'cancelled' } });
  if (updated.count === 0) return { ok: false, reason: 'wrong_status', booking };
  await prisma.$transaction([
    prisma.bookingProposal.updateMany({ where: { bookingId: id, status: 'open' }, data: { status: 'void' } }),
    prisma.bookingEvent.create({ data: { bookingId: id, actor: 'customer', actorId: userId, action: 'customer_cancelled' } }),
  ]);
  const after = await prisma.booking.findUniqueOrThrow({ where: { id } });
  const when = after.confirmedDate ? `原定 ${formatDateZh(after.confirmedDate)} ${after.confirmedStartTime ?? ''}` : '尚未確認時間';
  await notifyStoreEvent(id, 'cancelled', `${after.customerName}：${serviceLabels(after.services)}，${when}`);
  return { ok: true, booking: after };
}

/** 顧客可取消的狀態 */
export function isCustomerCancellable(status: BookingStatus): boolean {
  return CUSTOMER_CANCELLABLE.includes(status);
}

/** 顧客的進行中預約：待處理、等回覆、以及未來的已確認 */
export async function listCustomerBookings(userId: string): Promise<Booking[]> {
  await expireDueProposals();
  return prisma.booking.findMany({
    where: {
      lineUserId: userId,
      OR: [{ status: { in: OPEN_STATUSES } }, { status: 'confirmed', confirmedDate: { gte: todayYmd() } }],
    },
    orderBy: { createdAt: 'desc' },
    take: 10,
  });
}

/** 逾期提案的店家通知（每日排程呼叫） */
export async function notifyStoreExpired(bookingIds: number[]): Promise<void> {
  for (const id of bookingIds) {
    const b = await prisma.booking.findUnique({ where: { id } });
    if (!b) continue;
    await sendToStaff(proposalExpiredPayload(b), 'W11_store_expired');
    if (!NOTIFY_CFG.storeViaLine) continue;
    const message = buildStoreEventFlex({
      id,
      title: '顧客逾期未回覆替代時段',
      detail: `${b.customerName}（${b.phone}）未在期限內選擇時段，請再安排或來電聯繫。`,
      color: COLORS.warn,
      adminUrl: liffUrl('admin', `/bookings/${id}`),
    });
    for (const adminId of await notifyTargets()) await push(adminId, [message], { template: 'M11_store_expired', bookingId: id });
  }
}
