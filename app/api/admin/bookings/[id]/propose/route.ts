import { requireAdmin } from '@/lib/admin/session';
import { firstIssueMessage, proposeInputSchema } from '@/lib/booking/schema';
import { proposeAlternatives } from '@/lib/booking/service';
import { HttpError, withErrorHandling } from '@/lib/http';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withErrorHandling(async () => {
    const session = await requireAdmin(req);
    const id = Number((await ctx.params).id);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, '預約編號錯誤');
    const parsed = proposeInputSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, firstIssueMessage(parsed.error));
    const booking = await proposeAlternatives(id, parsed.data, session.userId);
    return Response.json({ id: booking.id, status: booking.status, proposalExpiresAt: booking.proposalExpiresAt });
  });
}
