import { sendSummaryFallback } from '@/lib/booking/service';
import { HttpError, withErrorHandling } from '@/lib/http';
import { requireLiffUser } from '@/lib/liff/auth';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withErrorHandling(async () => {
    const user = await requireLiffUser(req);
    const id = Number((await ctx.params).id);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, '預約編號錯誤');
    const result = await sendSummaryFallback(id, user.userId);
    return Response.json({ result });
  });
}
