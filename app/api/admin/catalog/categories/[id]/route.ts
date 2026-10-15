import { deleteCategory, updateCategory, type CategoryPatch } from '@/lib/admin/catalog';
import { requireCatalogEditor } from '@/lib/admin/session';
import { HttpError, withErrorHandling } from '@/lib/http';

/** 大項：改名、停用／啟用、上移／下移 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withErrorHandling(async () => {
    await requireCatalogEditor(req);
    const id = Number((await ctx.params).id);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, '大項編號錯誤');
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) throw new HttpError(400, '資料格式錯誤');
    const patch: CategoryPatch = {};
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
    return Response.json(await updateCategory(id, patch));
  });
}

/** 刪除大項：底下不能還有細項 */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withErrorHandling(async () => {
    await requireCatalogEditor(req);
    const id = Number((await ctx.params).id);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, '大項編號錯誤');
    await deleteCategory(id);
    return Response.json({ ok: true });
  });
}
