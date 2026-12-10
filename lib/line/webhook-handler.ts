import type { webhook } from '@line/bot-sdk';
import { STORE } from '@/config/salon';
import { isBookingKeyword, isMyBookingsKeyword, isStoreInfoKeyword, parseBookingRequest } from '@/lib/booking/keywords';
import { decodePostback } from '@/lib/booking/postback';
import {
  customerCancel,
  customerPick,
  customerReject,
  findBookingForUser,
  isCustomerCancellable,
  listCustomerBookings,
  markChatMessageReceived,
} from '@/lib/booking/service';
import { isUniqueViolation, prisma } from '@/lib/db';
import { liffUrl } from '@/lib/env';
import { lineClient } from '@/lib/line/client';
import {
  buildCancelConfirmFlex,
  buildConfirmedFlex,
  buildMyBookingsFlex,
  buildStoreInfoFlex,
  buildSummaryFlex,
} from '@/lib/line/flex/booking';
import { bookingSummaryRows } from '@/lib/booking/format';
import { buildEntryFlex } from '@/lib/line/flex/entry';
import { reply } from '@/lib/line/send';
import { loadCatalog } from '@/lib/admin/catalog';

export async function handleEvents(events: webhook.Event[]): Promise<void> {
  for (const ev of events) {
    try {
      if (!(await claimEvent(ev))) continue; // 重送或重複的事件
      await handleEvent(ev);
    } catch (e) {
      console.error('webhook event failed', ev.type, e);
    }
  }
}

/** 以 webhookEventId 去重；回傳 false 代表已處理過 */
async function claimEvent(ev: webhook.Event): Promise<boolean> {
  if (!ev.webhookEventId) return true;
  try {
    await prisma.webhookEvent.create({ data: { id: ev.webhookEventId } });
    return true;
  } catch (e) {
    if (isUniqueViolation(e)) return false;
    throw e;
  }
}

function userIdOf(ev: webhook.Event): string | undefined {
  const source = ev.source;
  return source && 'userId' in source ? source.userId : undefined;
}

async function handleEvent(ev: webhook.Event): Promise<void> {
  switch (ev.type) {
    case 'follow':
      return onFollow(ev);
    case 'unfollow':
      return onUnfollow(ev);
    case 'message':
      return onMessage(ev);
    case 'postback':
      return onPostback(ev);
    default:
      return;
  }
}

async function upsertCustomer(userId: string, following: boolean) {
  let profile: { displayName?: string; pictureUrl?: string } = {};
  if (following) {
    try {
      const p = await lineClient().getProfile(userId);
      profile = { displayName: p.displayName, pictureUrl: p.pictureUrl };
    } catch (e) {
      console.warn('getProfile failed', e);
    }
  }
  await prisma.customer.upsert({
    where: { lineUserId: userId },
    create: { lineUserId: userId, isFollowing: following, ...profile },
    update: { isFollowing: following, ...profile },
  });
}

async function onFollow(ev: webhook.FollowEvent): Promise<void> {
  const userId = userIdOf(ev);
  if (!userId) return;
  await upsertCustomer(userId, true);
  if (!ev.replyToken) return;
  await reply(
    ev.replyToken,
    [
      { type: 'text', text: `歡迎加入 ${STORE.shortName}！\n想預約服務，請點下方卡片的「立即預約」。` },
      buildEntryFlex(liffUrl('book')),
    ],
    { template: 'M8_welcome', toUserId: userId },
  );
}

/** 名稱多久向 LINE 重新查一次 */
const PROFILE_REFRESH_MS = 24 * 60 * 60 * 1000;

/**
 * 顧客有任何互動（訊息、貼圖、點卡片按鈕）就建檔並更新 LINE 名稱，
 * 後台「新增預約」與「人員」頁才搜得到他。已有資料且一天內更新過就不再查 LINE。
 * 只處理一對一聊天（source.type = user），群組內的發言者不一定是好友。
 */
export async function touchCustomer(ev: { source?: webhook.Source }): Promise<void> {
  const source = ev.source;
  if (!source || source.type !== 'user' || !source.userId) return;
  const existing = await prisma.customer.findUnique({
    where: { lineUserId: source.userId },
    select: { displayName: true, isFollowing: true, updatedAt: true },
  });
  const fresh = existing && existing.displayName && existing.isFollowing && Date.now() - existing.updatedAt.getTime() < PROFILE_REFRESH_MS;
  if (fresh) return;
  await upsertCustomer(source.userId, true);
}

async function onUnfollow(ev: webhook.UnfollowEvent): Promise<void> {
  const userId = userIdOf(ev);
  if (!userId) return;
  await prisma.customer.updateMany({ where: { lineUserId: userId }, data: { isFollowing: false } });
}

async function onMessage(ev: webhook.MessageEvent): Promise<void> {
  await touchCustomer(ev);
  if (ev.message.type !== 'text') return;
  const userId = userIdOf(ev);
  const replyToken = ev.replyToken;
  if (!userId || !replyToken) return;
  const text = ev.message.text;

  const code = parseBookingRequest(text);
  if (code !== null) return onBookingRequest(userId, replyToken, code);

  if (isBookingKeyword(text)) {
    await reply(replyToken, [buildEntryFlex(liffUrl('book'))], { template: 'M1_entry', toUserId: userId });
    return;
  }
  if (isMyBookingsKeyword(text)) return onMyBookings(userId, replyToken);
  if (isStoreInfoKeyword(text)) {
    await reply(replyToken, [buildStoreInfoFlex(liffUrl('book'))], { template: 'M14_store_info', toUserId: userId });
    return;
  }
  // 其他訊息不回覆，留給店長在官方帳號「聊天」人工處理
}

/** 「我的預約」／「取消預約」：列出進行中的預約，每筆附取消按鈕 */
async function onMyBookings(userId: string, replyToken: string): Promise<void> {
  const items = await listCustomerBookings(userId);
  if (items.length === 0) {
    await reply(replyToken, [{ type: 'text', text: '您目前沒有進行中的預約。' }, buildEntryFlex(liffUrl('book'))], {
      template: 'M12_my_bookings_empty',
      toUserId: userId,
    });
    return;
  }
  await reply(replyToken, [buildMyBookingsFlex(items, await loadCatalog())], { template: 'M12_my_bookings', toUserId: userId });
}

/** 顧客從 LIFF 送出「預約申請 #編號」：比對編號與 userId，免費回覆摘要 */
async function onBookingRequest(userId: string, replyToken: string, code: number): Promise<void> {
  try {
    await lineClient().showLoadingAnimation({ chatId: userId, loadingSeconds: 5 });
  } catch {
    // 顯示載入動畫失敗不影響流程
  }
  const booking = await findBookingForUser(code, userId);
  if (!booking) {
    await reply(replyToken, [{ type: 'text', text: `找不到預約申請 #${code}，請重新點選「立即預約」填寫。` }], {
      template: 'M2_not_found',
      toUserId: userId,
    });
    return;
  }
  await markChatMessageReceived(booking.id);
  await reply(replyToken, [buildSummaryFlex(booking, await loadCatalog())], {
    template: 'M2_summary',
    toUserId: userId,
    bookingId: booking.id,
  });
}

const STATUS_TEXT: Record<string, string> = {
  submitted: '待店家確認',
  proposed: '等您選擇替代時段',
  confirmed: '已確認',
  customer_rejected: '等店家再安排',
  expired: '等店家再安排',
  declined: '店家未能安排',
  cancelled: '已取消',
};

async function onPostback(ev: webhook.PostbackEvent): Promise<void> {
  await touchCustomer(ev);
  const userId = userIdOf(ev);
  const replyToken = ev.replyToken;
  if (!userId || !replyToken) return;
  const data = decodePostback(ev.postback.data);
  if (!data) return;
  const meta = { toUserId: userId, bookingId: data.b };
  const stale = async (status: string | undefined): Promise<void> => {
    await reply(
      replyToken,
      [{ type: 'text', text: status ? `這筆預約已處理（目前狀態：${STATUS_TEXT[status] ?? status}）。` : '找不到這筆預約。' }],
      { ...meta, template: 'M10_status' },
    );
  };

  switch (data.a) {
    case 'pick': {
      const r = await customerPick(data.b, userId, data.p ?? 0);
      if (!r.ok) {
        if (r.reason === 'expired') {
          await reply(replyToken, [{ type: 'text', text: '很抱歉，這些時段的回覆期限已過，店家會再與您聯繫。' }], { ...meta, template: 'M10_status' });
          return;
        }
        if (r.reason === 'bad_option') {
          await reply(replyToken, [{ type: 'text', text: '這個時段已無法選擇，請選擇其他時段或等店家聯繫。' }], { ...meta, template: 'M10_status' });
          return;
        }
        return stale(r.booking?.status);
      }
      const b = r.booking;
      await reply(
        replyToken,
        [
          buildConfirmedFlex(
            {
              id: b.id,
              confirmedDate: b.confirmedDate ?? '',
              confirmedStartTime: b.confirmedStartTime ?? '',
              confirmedDesigner: b.confirmedDesigner,
              services: b.services,
              customerName: b.customerName,
            },
            await loadCatalog(),
          ),
        ],
        { ...meta, template: 'M4_confirmed_reply' },
      );
      return;
    }
    case 'none': {
      const r = await customerReject(data.b, userId);
      if (!r.ok) return stale(r.booking?.status);
      await reply(replyToken, [{ type: 'text', text: '好的，已通知店家，店家會再為您安排或與您聯繫。' }], { ...meta, template: 'M10_rejected' });
      return;
    }
    case 'cancel': {
      const b = await findBookingForUser(data.b, userId);
      if (!b) return stale(undefined);
      if (!isCustomerCancellable(b.status)) return stale(b.status);
      const summary = bookingSummaryRows(b, await loadCatalog())
        .filter(([k]) => ['服務', '預估時間', '設計師', '希望日期', '希望時間'].includes(k))
        .map(([k, v]) => `${k}：${v}`)
        .join('\n');
      await reply(replyToken, [buildCancelConfirmFlex({ id: b.id, summary })], { ...meta, template: 'M13_cancel_confirm' });
      return;
    }
    case 'cancel_yes': {
      const r = await customerCancel(data.b, userId);
      if (!r.ok) return stale(r.booking?.status);
      await reply(
        replyToken,
        [{ type: 'text', text: `預約 #${data.b} 已取消。歡迎隨時再預約，傳「預約」即可。` }],
        { ...meta, template: 'M13_cancelled' },
      );
      return;
    }
    case 'keep': {
      await reply(replyToken, [{ type: 'text', text: `好的，預約 #${data.b} 維持不變。` }], { ...meta, template: 'M13_keep' });
      return;
    }
  }
}
