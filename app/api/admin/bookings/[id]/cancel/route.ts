import { requireAdmin } from '@/lib/admin/session';
import { cancelBookingByStore } from '@/lib/booking/service';
import { HttpError, withErrorHandling } from '@/lib/http';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withErrorHandling(async () => {
    const session = await requireAdmin(req);
    const id = Number((await ctx.params).id);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, '預約編號錯誤');
    const body = (await req.json().catch(() => ({}))) as { reason?: string };
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 200) : undefined;
    const booking = await cancelBookingByStore(id, reason || undefined, session.userId);
    return Response.json({ id: booking.id, status: booking.status });
  });
}
