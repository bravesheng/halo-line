import { requireAdmin } from '@/lib/admin/session';
import { firstIssueMessage, storeBookingInputSchema } from '@/lib/booking/schema';
import { createBookingByStore, listBookings, type AdminListView } from '@/lib/booking/service';
import { HttpError, withErrorHandling } from '@/lib/http';

const VIEWS: AdminListView[] = ['pending', 'waiting', 'upcoming', 'recent'];

export async function GET(req: Request) {
  return withErrorHandling(async () => {
    await requireAdmin(req);
    const view = new URL(req.url).searchParams.get('view') ?? 'pending';
    if (!VIEWS.includes(view as AdminListView)) throw new HttpError(400, 'view 參數錯誤');
    const bookings = await listBookings(view as AdminListView);
    return Response.json({ view, bookings });
  });
}

/** 店家代客建立預約（直接成立為已確認並通知顧客）；可帶 Idempotency-Key 讓重送回同一筆 */
export async function POST(req: Request) {
  return withErrorHandling(async () => {
    const session = await requireAdmin(req);
    const idempotencyKey = req.headers.get('idempotency-key')?.trim() || undefined;
    if (idempotencyKey && !/^[A-Za-z0-9-]{8,64}$/.test(idempotencyKey)) throw new HttpError(400, 'Idempotency-Key 格式錯誤');
    const parsed = storeBookingInputSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, firstIssueMessage(parsed.error));
    const { booking, created, notified } = await createBookingByStore(parsed.data, session.userId, idempotencyKey);
    return Response.json({ id: booking.id, status: booking.status, notified }, { status: created ? 201 : 200 });
  });
}
