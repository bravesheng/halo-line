import { requireAdmin, sessionCookieHeader } from '@/lib/admin/session';
import { withErrorHandling } from '@/lib/http';

export async function GET(req: Request) {
  return withErrorHandling(async () => {
    const session = await requireAdmin(req);
    return Response.json({ userId: session.userId, name: session.name });
  });
}

/** 登出 */
export async function DELETE() {
  return Response.json({ ok: true }, { headers: { 'set-cookie': sessionCookieHeader(null) } });
}
