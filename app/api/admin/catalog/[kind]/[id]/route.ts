import { deleteCatalogItem, updateCatalogItem, type CatalogPatch } from '@/lib/admin/catalog';
import { requireCatalogEditor } from '@/lib/admin/session';
import { HttpError, withErrorHandling } from '@/lib/http';
import { parseKind } from '../../kind';

/** 改名、停用／啟用、上移／下移、（細項）搬到別的大項（擁有者；CATALOG_EDIT_BY_STAFF 開啟時所有後台人員） */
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
    if ('categoryId' in body) {
      if (kind !== 'service') throw new HttpError(400, '只有服務細項可以搬大項');
      if (!Number.isInteger(body.categoryId) || (body.categoryId as number) <= 0) throw new HttpError(400, '大項編號錯誤');
      patch.categoryId = body.categoryId as number;
    }
    if ('durationMinutes' in body) {
      if (kind !== 'service') throw new HttpError(400, '只有服務細項可以設定參考時間');
      if (body.durationMinutes !== null && typeof body.durationMinutes !== 'number') {
        throw new HttpError(400, '參考時間格式錯誤');
      }
      patch.durationMinutes = body.durationMinutes as number | null;
    }
    if (Object.keys(patch).length === 0) throw new HttpError(400, '沒有要修改的欄位');
    return Response.json(await updateCatalogItem(kind, id, patch));
  });
}

/** 刪除細項／設計師：只有沒被任何預約用過的才能刪，否則回 409 請改用停用 */
export async function DELETE(req: Request, ctx: { params: Promise<{ kind: string; id: string }> }) {
  return withErrorHandling(async () => {
    await requireCatalogEditor(req);
    const params = await ctx.params;
    const kind = parseKind(params.kind);
    const id = Number(params.id);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, '項目編號錯誤');
    await deleteCatalogItem(kind, id);
    return Response.json({ ok: true });
  });
}
