import { randomUUID } from 'node:crypto';
import { MAX_OPEN_BOOKINGS_PER_CUSTOMER } from '@/config/salon';
import { assertActiveDesigner, assertActiveServices, loadCatalog } from '@/lib/admin/catalog';
import { availableDates, todayYmd } from '@/lib/booking/dates';
import type { BookingInput, ConfirmInput, StoreBookingInput } from '@/lib/booking/schema';
import { isValidSlot, normalizeSlots } from '@/lib/booking/slots';
import { isUniqueViolation, prisma } from '@/lib/db';
import { liffUrl } from '@/lib/env';
import {
  customerCancelledPayload,
  customerPickedPayload,
  customerRejectedPayload,
  newBookingPayload,
  proposalExpiredPayload,
} from '@/lib/push/payloads';
import { sendToStaff } from '@/lib/push/web-push';
import type { Booking, BookingStatus, Customer } from '@/lib/generated/prisma/client';
import { HttpError } from '@/lib/http';
import {
  buildConfirmedFlex,
  buildDeclinedFlex,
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
  const normalizedOptions = input.preferredOptions
    .map((o) => ({ date: o.date, slots: normalizeSlots(o.slots) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const bad = normalizedOptions.map((o) => o.date).filter((d) => !allowed.has(d));
  if (bad.length > 0) {
    throw new HttpError(400, `日期 ${bad.join('、')} 不在可預約範圍（明天起三週內，週三、週四公休）`);
  }
  if (normalizedOptions.some((o) => o.slots.length === 0)) {
    throw new HttpError(400, '每個希望日期請至少選擇一個時段');
  }
  const dates = normalizedOptions.map((o) => o.date);
  const slots = normalizeSlots(normalizedOptions.flatMap((o) => o.slots));
  const catalog = await loadCatalog();
  assertActiveServices(input.services, catalog);
  assertActiveDesigner(input.designer, catalog);

  // 只有「本人」的姓名電話才記成下次預填的資料；幫家人／朋友預約時不覆蓋
  const ownContact = input.serviceTarget === 'self' ? { lastName: input.customerName, lastPhone: input.phone } : {};
  const customer = await prisma.customer.upsert({
    where: { lineUserId: user.userId },
    create: {
      lineUserId: user.userId,
      displayName: user.name,
      pictureUrl: user.picture,
      ...ownContact,
    },
    update: {
      displayName: user.name,
      pictureUrl: user.picture,
      ...ownContact,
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
        preferredOptions: normalizedOptions,
        customerNote: input.customerNote || null,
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

/** 顧客打開預約表單就建檔／更新 LINE 名稱與頭像，後台搜尋才找得到；是否為好友以 Webhook 的追蹤事件為準 */
export async function rememberLiffUser(user: LiffIdentity): Promise<Customer> {
  return prisma.customer.upsert({
    where: { lineUserId: user.userId },
    create: { lineUserId: user.userId, displayName: user.name, pictureUrl: user.picture },
    update: { displayName: user.name ?? undefined, pictureUrl: user.picture ?? undefined },
  });
}

/** 店家通知：Web Push 給所有人員已開啟通知的裝置 */
export async function notifyStoreNewBooking(booking: Booking): Promise<void> {
  await sendToStaff(newBookingPayload(booking, await loadCatalog()), 'W3_store_new');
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
  const ok = await push(userId, [buildSummaryFlex(booking, await loadCatalog())], { template: 'M7_summary_fallback', bookingId: id });
  if (!ok) return 'failed';
  await prisma.booking.update({ where: { id }, data: { summarySentAt: new Date() } });
  return 'sent';
}

export async function confirmBooking(id: number, input: ConfirmInput, actorId: string): Promise<Booking> {
  const catalog = await loadCatalog();
  assertActiveDesigner(input.designer, catalog);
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
      buildConfirmedFlex(
        {
          id: booking.id,
          confirmedDate: input.date,
          confirmedStartTime: input.startTime,
          confirmedDesigner: input.designer,
          services: booking.services,
          customerName: booking.customerName,
        },
        catalog,
      ),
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
import type { ProposeInput } from '@/lib/booking/schema';
import { buildProposalFlex } from '@/lib/line/flex/booking';

/** 顧客動作後通知店家（Web Push；「已選時段」可用 NOTIFY.storeOnCustomerPick 關閉） */
export async function notifyStoreEvent(bookingId: number, kind: 'picked' | 'rejected' | 'cancelled'): Promise<void> {
  if (kind === 'picked' && !NOTIFY.storeOnCustomerPick) return;
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) return;
  const catalog = await loadCatalog();
  const payload =
    kind === 'picked'
      ? customerPickedPayload(booking, catalog)
      : kind === 'rejected'
        ? customerRejectedPayload(booking)
        : customerCancelledPayload(booking, catalog);
  await sendToStaff(payload, `W11_store_${kind}`);
}

/** 店家提出 1～3 組替代時段：舊提案作廢、狀態改 proposed、Push M5 給顧客 */
export async function proposeAlternatives(id: number, input: ProposeInput, actorId: string): Promise<Booking> {
  const today = todayYmd();
  const options = input.options.slice(0, PROPOSAL_MAX_OPTIONS);
  if (options.some((o) => o.date < today)) throw new HttpError(400, '替代時段不能是過去的日期');
  const catalog = await loadCatalog();
  for (const o of options) assertActiveDesigner(o.designer, catalog);
  const expiresAt = new Date(Date.now() + input.expiresInMinutes * 60 * 1000);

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
    [buildProposalFlex({ id, services: booking.services, options: options.map((o, i) => ({ seq: i + 1, ...o })), expiresAt }, catalog)],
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
  await notifyStoreEvent(id, 'picked');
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
  await notifyStoreEvent(id, 'rejected');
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
  await notifyStoreEvent(id, 'cancelled');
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
  }
}

// ---------------------------------------------------------------------------
// 店家代客建立預約（後台）
// ---------------------------------------------------------------------------

export interface StoreBookingResult {
  booking: Booking;
  created: boolean;
  /** M4 預約成功卡片是否成功推送；false 時請店家改用電話告知 */
  notified: boolean;
}

async function wasConfirmNotified(bookingId: number): Promise<boolean> {
  return (await prisma.messageLog.count({ where: { bookingId, template: 'M4_confirmed', ok: true } })) > 0;
}

/**
 * 店家在後台替顧客建立預約：
 * - 只限已加入官方帳號的顧客（customers 有資料且未封鎖），否則 LINE 通知送不到
 * - 直接成立為 confirmed，推送 M4 預約成功卡片；隔日提醒由既有排程處理
 * - 不受顧客自助預約的「明天起三週內」與「同時最多 2 筆」限制，店家自行判斷
 * - 帶 idempotencyKey 時重送回同一筆（後台表單重試用）
 */
export async function createBookingByStore(
  input: StoreBookingInput,
  actorId: string,
  idempotencyKey?: string,
): Promise<StoreBookingResult> {
  if (input.date < todayYmd()) throw new HttpError(400, '預約日期不能是過去的日期');
  const catalog = await loadCatalog();
  assertActiveServices(input.services, catalog);
  assertActiveDesigner(input.designer, catalog);

  const customer = await prisma.customer.findUnique({ where: { lineUserId: input.lineUserId } });
  if (!customer) throw new HttpError(404, '找不到這位顧客：請先請顧客把官方帳號加為好友，或傳一則訊息給官方帳號');
  if (!customer.isFollowing) throw new HttpError(409, '這位顧客已封鎖或移除官方帳號，LINE 通知會送不到；請顧客重新加入後再建立');

  const key = `store-${idempotencyKey ?? randomUUID()}`;
  const idemWhere = { lineUserId_idempotencyKey: { lineUserId: customer.lineUserId, idempotencyKey: key } };
  if (idempotencyKey) {
    const existing = await prisma.booking.findUnique({ where: idemWhere });
    if (existing) return { booking: existing, created: false, notified: await wasConfirmNotified(existing.id) };
  }

  if (input.serviceTarget === 'self') {
    await prisma.customer.update({
      where: { id: customer.id },
      data: { lastName: input.customerName, lastPhone: input.phone },
    });
  }

  let booking: Booking;
  try {
    booking = await prisma.booking.create({
      data: {
        customerId: customer.id,
        lineUserId: customer.lineUserId,
        idempotencyKey: key,
        customerName: input.customerName,
        phone: input.phone,
        serviceTarget: input.serviceTarget,
        services: input.services,
        designer: input.designer,
        preferredDates: [input.date],
        preferredSlots: isValidSlot(input.startTime) ? [input.startTime] : [],
        preferredOptions: isValidSlot(input.startTime) ? [{ date: input.date, slots: [input.startTime] }] : [],
        status: 'confirmed',
        confirmedDate: input.date,
        confirmedStartTime: input.startTime,
        confirmedDesigner: input.designer,
        storeNote: input.note ?? null,
        events: {
          create: {
            actor: 'store',
            actorId,
            action: 'store_created',
            payload: { date: input.date, startTime: input.startTime, designer: input.designer, note: input.note ?? null },
          },
        },
      },
    });
  } catch (e) {
    if (idempotencyKey && isUniqueViolation(e)) {
      const again = await prisma.booking.findUnique({ where: idemWhere });
      if (again) return { booking: again, created: false, notified: await wasConfirmNotified(again.id) };
    }
    throw e;
  }

  const notified = await push(
    booking.lineUserId,
    [
      buildConfirmedFlex(
        {
          id: booking.id,
          confirmedDate: input.date,
          confirmedStartTime: input.startTime,
          confirmedDesigner: input.designer,
          services: booking.services,
          customerName: booking.customerName,
        },
        catalog,
      ),
    ],
    { template: 'M4_confirmed', bookingId: booking.id },
  );
  return { booking, created: true, notified };
}
