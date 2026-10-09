import { requireAdmin } from '@/lib/admin/session';
import { getBookingDetail } from '@/lib/booking/service';
import { HttpError, withErrorHandling } from '@/lib/http';

function parseId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, '預約編號錯誤');
  return id;
}

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withErrorHandling(async () => {
    await requireAdmin(req);
    const id = parseId((await ctx.params).id);
    return Response.json(await getBookingDetail(id));
  });
}
