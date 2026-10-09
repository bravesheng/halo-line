import type { webhook } from '@line/bot-sdk';
import { STORE } from '@/config/salon';
import { bookingSummaryText } from '@/lib/booking/format';
import { isBookingKeyword, parseBookingRequest } from '@/lib/booking/keywords';
import { decodePostback } from '@/lib/booking/postback';
import { isUniqueViolation, prisma } from '@/lib/db';
import { liffUrl } from '@/lib/env';
import { lineClient } from '@/lib/line/client';
import { buildEntryFlex } from '@/lib/line/flex/entry';
import { reply } from '@/lib/line/send';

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

async function onUnfollow(ev: webhook.UnfollowEvent): Promise<void> {
  const userId = userIdOf(ev);
  if (!userId) return;
  await prisma.customer.updateMany({ where: { lineUserId: userId }, data: { isFollowing: false } });
}

async function onMessage(ev: webhook.MessageEvent): Promise<void> {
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
  // 其他訊息不回覆，留給店長在官方帳號「聊天」人工處理
}

/** 顧客從 LIFF 送出「預約申請 #編號」：比對編號與 userId，免費回覆摘要 */
async function onBookingRequest(userId: string, replyToken: string, code: number): Promise<void> {
  try {
    await lineClient().showLoadingAnimation({ chatId: userId, loadingSeconds: 5 });
  } catch {
    // 顯示載入動畫失敗不影響流程
  }
  const booking = await prisma.booking.findFirst({ where: { id: code, lineUserId: userId } });
  if (!booking) {
    await reply(replyToken, [{ type: 'text', text: `找不到預約申請 #${code}，請重新點選「立即預約」填寫。` }], {
      template: 'M2_not_found',
      toUserId: userId,
    });
    return;
  }
  if (!booking.chatMessageReceivedAt) {
    await prisma.booking.update({
      where: { id: booking.id },
      data: { chatMessageReceivedAt: new Date(), summarySentAt: new Date() },
    });
  }
  // Phase 1 會改成 Flex 卡片；先以文字摘要回覆
  await reply(replyToken, [{ type: 'text', text: bookingSummaryText(booking) }], {
    template: 'M2_summary',
    toUserId: userId,
    bookingId: booking.id,
  });
}

async function onPostback(ev: webhook.PostbackEvent): Promise<void> {
  const userId = userIdOf(ev);
  if (!userId || !ev.replyToken) return;
  const data = decodePostback(ev.postback.data);
  if (!data) return;
  // Phase 2：pick / none / cancel
  await reply(ev.replyToken, [{ type: 'text', text: '這個功能還在建置中，店家會再與您聯繫。' }], {
    template: 'M10_status',
    toUserId: userId,
    bookingId: data.b,
  });
}
