import { requireAdmin } from '@/lib/admin/session';
import { listBookings, type AdminListView } from '@/lib/booking/service';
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
