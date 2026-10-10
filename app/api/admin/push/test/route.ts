import { requireAdmin } from '@/lib/admin/session';
import { withErrorHandling } from '@/lib/http';
import { testPayload } from '@/lib/push/payloads';
import { sendToUser } from '@/lib/push/web-push';

/** 對目前使用者的所有裝置送一則測試通知 */
export async function POST(req: Request) {
  return withErrorHandling(async () => {
    const session = await requireAdmin(req);
    const result = await sendToUser(session.userId, testPayload(session.name || '店家'), 'W0_test');
    return Response.json(result);
  });
}
