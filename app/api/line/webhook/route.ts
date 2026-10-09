import { validateSignature, type webhook } from '@line/bot-sdk';
import { waitUntil } from '@vercel/functions';
import { getLineEnv } from '@/lib/env';
import { handleEvents } from '@/lib/line/webhook-handler';

export async function GET() {
  return Response.json({ ok: true, service: 'halo-line webhook' });
}

/**
 * LINE Webhook。
 * 1. 以 Channel secret 驗證 x-line-signature（原始 body）。
 * 2. 立刻回 200，事件在背景處理（reply token 一分鐘內有效）。
 * LINE 後台的 Verify 會送 events 為空的請求，同樣回 200。
 */
export async function POST(req: Request) {
  const body = await req.text();
  const signature = req.headers.get('x-line-signature') ?? '';
  if (!validateSignature(body, getLineEnv().LINE_CHANNEL_SECRET, signature)) {
    return new Response('invalid signature', { status: 401 });
  }
  const payload = JSON.parse(body) as webhook.CallbackRequest;
  if (payload.events.length > 0) waitUntil(handleEvents(payload.events));
  return Response.json({ ok: true });
}
