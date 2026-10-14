import { searchCustomers } from '@/lib/admin/customers';
import { requireAdmin } from '@/lib/admin/session';
import { withErrorHandling } from '@/lib/http';

/** 後台挑選顧客：?q= 可用 LINE 名稱、姓名或電話搜尋，最多 50 筆 */
export async function GET(req: Request) {
  return withErrorHandling(async () => {
    await requireAdmin(req);
    const q = new URL(req.url).searchParams.get('q') ?? '';
    return Response.json({ customers: await searchCustomers(q.slice(0, 50)) });
  });
}
