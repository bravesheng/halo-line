import { updateCatalogItem, type CatalogPatch } from '@/lib/admin/catalog';
import { requireCatalogEditor } from '@/lib/admin/session';
import { HttpError, withErrorHandling } from '@/lib/http';
import { parseKind } from '../../kind';

/** 改名、停用／啟用、上移／下移（擁有者；CATALOG_EDIT_BY_STAFF 開啟時所有後台人員） */
export async function PATCH(req: Request, ctx: { params: Promise<{ kind: string; id: string }> }) {
  return withErrorHandling(async () => {
    await requireCatalogEditor(req);
    const params = await ctx.params;
    const kind = parseKind(params.kind);
    const id = Number(params.id);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, '項目編號錯誤');
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) throw new HttpError(400, '資料格式錯誤');
    const patch: CatalogPatch = {};
    if ('label' in body) {
      if (typeof body.label !== 'string') throw new HttpError(400, '名稱格式錯誤');
      patch.label = body.label;
    }
    if ('isActive' in body) {
      if (typeof body.isActive !== 'boolean') throw new HttpError(400, 'isActive 格式錯誤');
      patch.isActive = body.isActive;
    }
    if ('move' in body) {
      if (body.move !== 'up' && body.move !== 'down') throw new HttpError(400, 'move 需為 up 或 down');
      patch.move = body.move;
    }
    if (Object.keys(patch).length === 0) throw new HttpError(400, '沒有要修改的欄位');
    return Response.json(await updateCatalogItem(kind, id, patch));
  });
}
