import webpush, { WebPushError } from 'web-push';
import { prisma } from '@/lib/db';
import { adminUserIds, getPushEnv } from '@/lib/env';
import type { StaffPushPayload } from '@/lib/push/payloads';

let configured = false;

function ready(): boolean {
  const env = getPushEnv();
  if (!env) return false;
  if (!configured) {
    webpush.setVapidDetails(env.WEB_PUSH_SUBJECT, env.NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY, env.WEB_PUSH_PRIVATE_KEY);
    configured = true;
  }
  return true;
}

export interface SendResult {
  sent: number;
  failed: number;
  removed: number;
}

async function log(toUserId: string, template: string, ok: boolean, error?: string) {
  try {
    await prisma.messageLog.create({ data: { kind: 'webpush', toUserId, template, ok, error } });
  } catch (e) {
    console.error('message_log write failed', e);
  }
}

/** 對一組訂閱送出通知；404／410 代表訂閱已失效，直接刪除 */
async function sendToSubscriptions(
  subs: Array<{ id: number; lineUserId: string; endpoint: string; p256dh: string; auth: string }>,
  payload: StaffPushPayload,
  template: string,
): Promise<SendResult> {
  const result: SendResult = { sent: 0, failed: 0, removed: 0 };
  if (subs.length === 0) return result;
  if (!ready()) {
    console.warn('Web Push 未設定（缺少 VAPID 金鑰），略過店家通知');
    return result;
  }
  const body = JSON.stringify(payload);
  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          body,
          { TTL: 60 * 60 * 12, urgency: 'high' },
        );
        result.sent++;
        await prisma.pushSubscription.update({ where: { id: sub.id }, data: { lastUsedAt: new Date(), failures: 0 } });
        await log(sub.lineUserId, template, true);
      } catch (e) {
        const status = e instanceof WebPushError ? e.statusCode : 0;
        const message = e instanceof Error ? `${status} ${e.message}`.slice(0, 300) : String(e);
        if (status === 404 || status === 410) {
          await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
          result.removed++;
        } else {
          await prisma.pushSubscription.update({ where: { id: sub.id }, data: { failures: { increment: 1 } } }).catch(() => undefined);
          result.failed++;
        }
        await log(sub.lineUserId, template, false, message);
      }
    }),
  );
  return result;
}

/** 收通知的店家人員：環境變數擁有者 ∪ 啟用且開啟通知的店員 */
export async function staffUserIdsForNotification(): Promise<string[]> {
  const rows = await prisma.storeAdmin.findMany({
    where: { isActive: true, notifyNewBooking: true },
    select: { lineUserId: true },
  });
  return [...new Set([...adminUserIds(), ...rows.map((r) => r.lineUserId)])];
}

/** 送給所有店家人員的所有裝置 */
export async function sendToStaff(payload: StaffPushPayload, template: string): Promise<SendResult> {
  const userIds = await staffUserIdsForNotification();
  const subs = await prisma.pushSubscription.findMany({ where: { lineUserId: { in: userIds } } });
  return sendToSubscriptions(subs, payload, template);
}

/** 只送給某一位（測試通知用） */
export async function sendToUser(userId: string, payload: StaffPushPayload, template: string): Promise<SendResult> {
  const subs = await prisma.pushSubscription.findMany({ where: { lineUserId: userId } });
  return sendToSubscriptions(subs, payload, template);
}

export function isWebPushConfigured(): boolean {
  return getPushEnv() !== null;
}
