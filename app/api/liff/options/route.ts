import { DESIGNERS, SERVICES, SERVICE_TARGETS, STORE } from '@/config/salon';
import { availableDates } from '@/lib/booking/dates';
import { OPEN_STATUSES } from '@/lib/booking/service';
import { ALL_SLOTS } from '@/lib/booking/slots';
import { prisma } from '@/lib/db';
import { withErrorHandling } from '@/lib/http';
import { requireLiffUser } from '@/lib/liff/auth';

/** 表單需要的選項與預填資料 */
export async function GET(req: Request) {
  return withErrorHandling(async () => {
    const user = await requireLiffUser(req);
    const [customer, openBookings] = await Promise.all([
      prisma.customer.findUnique({ where: { lineUserId: user.userId } }),
      prisma.booking.findMany({
        where: { lineUserId: user.userId, status: { in: OPEN_STATUSES } },
        select: { id: true, status: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return Response.json({
      store: { name: STORE.name, phones: STORE.phones, hoursText: STORE.hoursText },
      services: SERVICES,
      designers: DESIGNERS,
      serviceTargets: SERVICE_TARGETS,
      dates: availableDates(),
      slots: ALL_SLOTS,
      profile: {
        displayName: user.name ?? customer?.displayName ?? '',
        lastName: customer?.lastName ?? '',
        lastPhone: customer?.lastPhone ?? '',
      },
      openBookings,
    });
  });
}
