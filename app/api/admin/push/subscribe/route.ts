import { requireAdmin } from '@/lib/admin/session';
import { prisma } from '@/lib/db';
import { HttpError, withErrorHandling } from '@/lib/http';

interface SubscriptionBody {
  endpoint?: string;
  keys?: { p256dh?: string; auth?: string };
}

/** 儲存這台裝置的 Web Push 訂閱 */
export async function POST(req: Request) {
  return withErrorHandling(async () => {
    const session = await requireAdmin(req);
    const body = (await req.json().catch(() => null)) as { subscription?: SubscriptionBody } | null;
    const sub = body?.subscription;
    if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys.auth) throw new HttpError(400, '訂閱資料不完整');
    if (!/^https:\/\//.test(sub.endpoint)) throw new HttpError(400, 'endpoint 格式錯誤');
    const row = await prisma.pushSubscription.upsert({
      where: { endpoint: sub.endpoint },
      create: {
        lineUserId: session.userId,
        endpoint: sub.endpoint,
        p256dh: sub.keys.p256dh,
        auth: sub.keys.auth,
        userAgent: req.headers.get('user-agent')?.slice(0, 200),
      },
      update: { lineUserId: session.userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth, failures: 0 },
    });
    return Response.json({ id: row.id });
  });
}

/** 取消這台裝置的訂閱 */
export async function DELETE(req: Request) {
  return withErrorHandling(async () => {
    const session = await requireAdmin(req);
    const body = (await req.json().catch(() => null)) as { endpoint?: string } | null;
    if (!body?.endpoint) throw new HttpError(400, '缺少 endpoint');
    await prisma.pushSubscription.deleteMany({ where: { endpoint: body.endpoint, lineUserId: session.userId } });
    return Response.json({ ok: true });
  });
}
