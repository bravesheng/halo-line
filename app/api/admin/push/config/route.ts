import { requireAdmin } from '@/lib/admin/session';
import { getPushEnv } from '@/lib/env';
import { prisma } from '@/lib/db';
import { withErrorHandling } from '@/lib/http';

/** 前端訂閱所需的公開金鑰與目前使用者的訂閱數 */
export async function GET(req: Request) {
  return withErrorHandling(async () => {
    const session = await requireAdmin(req);
    const env = getPushEnv();
    const subscriptions = await prisma.pushSubscription.findMany({
      where: { lineUserId: session.userId },
      select: { id: true, endpoint: true, userAgent: true, createdAt: true, lastUsedAt: true, failures: true },
      orderBy: { createdAt: 'desc' },
    });
    return Response.json({
      configured: env !== null,
      publicKey: env?.NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY ?? null,
      subscriptions: subscriptions.map((s) => ({ ...s, endpoint: s.endpoint.slice(0, 40) + '…' })),
    });
  });
}
