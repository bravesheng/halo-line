import { canEditCatalog, createSessionToken, sessionCookieHeader } from '@/lib/admin/session';
import { isAllowedAdmin, isOwner } from '@/lib/admin/staff';
import { HttpError, withErrorHandling } from '@/lib/http';
import { verifyLiffIdToken } from '@/lib/line/id-token';

/** 後台登入：後台 LIFF 的 ID Token → 白名單檢查 → session cookie */
export async function POST(req: Request) {
  return withErrorHandling(async () => {
    const body = (await req.json().catch(() => null)) as { idToken?: string } | null;
    if (!body?.idToken) throw new HttpError(400, '缺少 idToken');
    const user = await verifyLiffIdToken(body.idToken);
    if (!(await isAllowedAdmin(user.userId))) {
      return Response.json({ error: '此 LINE 帳號沒有後台權限', userId: user.userId }, { status: 403 });
    }
    const token = createSessionToken({ userId: user.userId, name: user.name ?? '' });
    return Response.json(
      { userId: user.userId, name: user.name ?? '', isOwner: isOwner(user.userId), canEditCatalog: canEditCatalog(user.userId) },
      { headers: { 'set-cookie': sessionCookieHeader(token) } },
    );
  });
}
