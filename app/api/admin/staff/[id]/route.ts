import { requireOwner } from '@/lib/admin/session';
import { removeStaff, updateStaff } from '@/lib/admin/staff';
import { HttpError, withErrorHandling } from '@/lib/http';

function parseId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, '人員編號錯誤');
  return id;
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withErrorHandling(async () => {
    await requireOwner(req);
    const id = parseId((await ctx.params).id);
    const body = (await req.json().catch(() => ({}))) as { notifyNewBooking?: boolean; isActive?: boolean; name?: string };
    const patch: { notifyNewBooking?: boolean; isActive?: boolean; name?: string } = {};
    if (typeof body.notifyNewBooking === 'boolean') patch.notifyNewBooking = body.notifyNewBooking;
    if (typeof body.isActive === 'boolean') patch.isActive = body.isActive;
    if (typeof body.name === 'string') patch.name = body.name.trim().slice(0, 30);
    const row = await updateStaff(id, patch);
    return Response.json({ id: row.id, notifyNewBooking: row.notifyNewBooking, isActive: row.isActive });
  });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withErrorHandling(async () => {
    await requireOwner(req);
    await removeStaff(parseId((await ctx.params).id));
    return Response.json({ ok: true });
  });
}
