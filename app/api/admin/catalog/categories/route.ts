import { createCategory } from '@/lib/admin/catalog';
import { requireCatalogEditor } from '@/lib/admin/session';
import { HttpError, withErrorHandling } from '@/lib/http';

/** 新增服務大項 */
export async function POST(req: Request) {
  return withErrorHandling(async () => {
    await requireCatalogEditor(req);
    const body = (await req.json().catch(() => null)) as { label?: unknown } | null;
    if (typeof body?.label !== 'string') throw new HttpError(400, '請填寫名稱');
    return Response.json(await createCategory(body.label), { status: 201 });
  });
}
