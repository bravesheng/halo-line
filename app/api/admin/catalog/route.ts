import { loadCatalog } from '@/lib/admin/catalog';
import { requireAdmin } from '@/lib/admin/session';
import { withErrorHandling } from '@/lib/http';

/** 服務項目與設計師清單（含停用），後台顯示名稱與設定頁共用 */
export async function GET(req: Request) {
  return withErrorHandling(async () => {
    await requireAdmin(req);
    return Response.json(await loadCatalog());
  });
}
