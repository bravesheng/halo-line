import { waitUntil } from '@vercel/functions';
import { bookingRequestMessage } from '@/lib/booking/keywords';
import { bookingInputSchema, firstIssueMessage } from '@/lib/booking/schema';
import { createBooking, notifyStoreNewBooking } from '@/lib/booking/service';
import { HttpError, withErrorHandling } from '@/lib/http';
import { requireLiffUser } from '@/lib/liff/auth';

export async function POST(req: Request) {
  return withErrorHandling(async () => {
    const user = await requireLiffUser(req);
    const idempotencyKey = req.headers.get('idempotency-key')?.trim() ?? '';
    if (!/^[A-Za-z0-9-]{8,64}$/.test(idempotencyKey)) throw new HttpError(400, '缺少 Idempotency-Key');
    const parsed = bookingInputSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, firstIssueMessage(parsed.error));

    const { booking, created } = await createBooking(user, parsed.data, idempotencyKey);
    if (created) waitUntil(notifyStoreNewBooking(booking));
    return Response.json(
      { id: booking.id, code: `#${booking.id}`, message: bookingRequestMessage(booking.id), status: booking.status },
      { status: created ? 201 : 200 },
    );
  });
}
