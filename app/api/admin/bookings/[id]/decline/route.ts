import { requireAdmin } from '@/lib/admin/session';
import { declineInputSchema, firstIssueMessage } from '@/lib/booking/schema';
import { declineBooking } from '@/lib/booking/service';
import { HttpError, withErrorHandling } from '@/lib/http';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withErrorHandling(async () => {
    const session = await requireAdmin(req);
    const id = Number((await ctx.params).id);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, '預約編號錯誤');
    const parsed = declineInputSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, firstIssueMessage(parsed.error));
    const booking = await declineBooking(id, parsed.data.reason, session.userId);
    return Response.json({ id: booking.id, status: booking.status });
  });
}
