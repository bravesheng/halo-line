import { createCatalogItem } from '@/lib/admin/catalog';
import { requireCatalogEditor } from '@/lib/admin/session';
import { HttpError, withErrorHandling } from '@/lib/http';
import { parseKind } from '../kind';

/** 新增服務項目／設計師（擁有者；CATALOG_EDIT_BY_STAFF 開啟時所有後台人員） */
export async function POST(req: Request, ctx: { params: Promise<{ kind: string }> }) {
  return withErrorHandling(async () => {
    await requireCatalogEditor(req);
    const kind = parseKind((await ctx.params).kind);
    const body = (await req.json().catch(() => null)) as { label?: unknown } | null;
    if (typeof body?.label !== 'string') throw new HttpError(400, '請填寫名稱');
    const item = await createCatalogItem(kind, body.label);
    return Response.json(item, { status: 201 });
  });
}
