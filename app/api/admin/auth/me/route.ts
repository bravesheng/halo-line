import { canEditCatalog, requireAdmin, sessionCookieHeader } from '@/lib/admin/session';
import { isOwner } from '@/lib/admin/staff';
import { withErrorHandling } from '@/lib/http';

export async function GET(req: Request) {
  return withErrorHandling(async () => {
    const session = await requireAdmin(req);
    return Response.json({
      userId: session.userId,
      name: session.name,
      isOwner: isOwner(session.userId),
      canEditCatalog: canEditCatalog(session.userId),
    });
  });
}

/** 登出 */
export async function DELETE() {
  return Response.json({ ok: true }, { headers: { 'set-cookie': sessionCookieHeader(null) } });
}
