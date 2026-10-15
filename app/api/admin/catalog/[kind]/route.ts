import { createCatalogItem } from '@/lib/admin/catalog';
import { requireCatalogEditor } from '@/lib/admin/session';
import { HttpError, withErrorHandling } from '@/lib/http';
import { parseKind } from '../kind';

/** 新增服務細項（需帶 categoryId）／設計師（擁有者；CATALOG_EDIT_BY_STAFF 開啟時所有後台人員） */
export async function POST(req: Request, ctx: { params: Promise<{ kind: string }> }) {
  return withErrorHandling(async () => {
    await requireCatalogEditor(req);
    const kind = parseKind((await ctx.params).kind);
    const body = (await req.json().catch(() => null)) as { label?: unknown; categoryId?: unknown } | null;
    if (typeof body?.label !== 'string') throw new HttpError(400, '請填寫名稱');
    let categoryId: number | undefined;
    if (body.categoryId !== undefined) {
      if (!Number.isInteger(body.categoryId) || (body.categoryId as number) <= 0) throw new HttpError(400, '大項編號錯誤');
      categoryId = body.categoryId as number;
    }
    const item = await createCatalogItem(kind, body.label, categoryId);
    return Response.json(item, { status: 201 });
  });
}
