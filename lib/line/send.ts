import type { messagingApi } from '@line/bot-sdk';
import { prisma } from '@/lib/db';
import { lineClient } from '@/lib/line/client';

export type Message = messagingApi.Message;

export interface SendMeta {
  /** 訊息樣板代號，例如 M1_entry */
  template: string;
  toUserId?: string;
  bookingId?: number;
}

function errorText(e: unknown): string {
  if (typeof e === 'object' && e !== null) {
    const { status, body, message } = e as { status?: number; body?: string; message?: string };
    return [status, message, body].filter(Boolean).join(' ').slice(0, 500);
  }
  return String(e).slice(0, 500);
}

async function log(kind: 'reply' | 'push', meta: SendMeta, ok: boolean, error?: string) {
  try {
    await prisma.messageLog.create({
      data: {
        kind,
        toUserId: meta.toUserId ?? '',
        bookingId: meta.bookingId,
        template: meta.template,
        ok,
        error,
      },
    });
  } catch (e) {
    console.error('message_log write failed', e);
  }
}

/** Reply 不計入訊息額度；reply token 一分鐘內、只能用一次 */
export async function reply(replyToken: string, messages: Message[], meta: SendMeta): Promise<boolean> {
  try {
    await lineClient().replyMessage({ replyToken, messages });
    await log('reply', meta, true);
    return true;
  } catch (e) {
    console.error('reply failed', meta.template, errorText(e));
    await log('reply', meta, false, errorText(e));
    return false;
  }
}

/** Push 計入每月訊息額度 */
export async function push(to: string, messages: Message[], meta: SendMeta): Promise<boolean> {
  try {
    await lineClient().pushMessage({ to, messages });
    await log('push', { ...meta, toUserId: to }, true);
    return true;
  } catch (e) {
    console.error('push failed', meta.template, errorText(e));
    await log('push', { ...meta, toUserId: to }, false, errorText(e));
    return false;
  }
}
