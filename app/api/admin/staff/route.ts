import { requireAdmin, requireOwner } from '@/lib/admin/session';
import { addStaff, listStaff } from '@/lib/admin/staff';
import { HttpError, withErrorHandling } from '@/lib/http';

export async function GET(req: Request) {
  return withErrorHandling(async () => {
    await requireAdmin(req);
    return Response.json(await listStaff());
  });
}

export async function POST(req: Request) {
  return withErrorHandling(async () => {
    const session = await requireOwner(req);
    const body = (await req.json().catch(() => null)) as
      | { lineUserId?: string; name?: string; notifyNewBooking?: boolean }
      | null;
    if (!body?.lineUserId) throw new HttpError(400, '缺少 lineUserId');
    const row = await addStaff(
      { lineUserId: body.lineUserId.trim(), name: body.name ?? '', notifyNewBooking: body.notifyNewBooking !== false },
      session.userId,
    );
    return Response.json({ id: row.id }, { status: 201 });
  });
}
