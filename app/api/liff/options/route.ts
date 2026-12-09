import { SERVICE_TARGETS, STORE } from '@/config/salon';
import { loadCatalog } from '@/lib/admin/catalog';
import { availableDates } from '@/lib/booking/dates';
import { activeItems, serviceGroups } from '@/lib/catalog';
import { OPEN_STATUSES, rememberLiffUser } from '@/lib/booking/service';
import { ALL_SLOTS } from '@/lib/booking/slots';
import { prisma } from '@/lib/db';
import { withErrorHandling } from '@/lib/http';
import { requireLiffUser } from '@/lib/liff/auth';

/** 表單需要的選項與預填資料 */
export async function GET(req: Request) {
  return withErrorHandling(async () => {
    const user = await requireLiffUser(req);
    const [customer, openBookings, catalog] = await Promise.all([
      rememberLiffUser(user),
      prisma.booking.findMany({
        where: { lineUserId: user.userId, status: { in: OPEN_STATUSES } },
        select: { id: true, status: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      }),
      loadCatalog(),
    ]);
    // 只列有可選細項的大項；services 是攤平後的清單，表單拿來查名稱
    const groups = serviceGroups(catalog).filter((g) => g.services.length > 0);
    return Response.json({
      store: { name: STORE.name, phones: STORE.phones, hoursText: STORE.hoursText },
      serviceGroups: groups.map((g) => ({
        label: g.category.label,
        services: g.services.map(({ code, label, durationMinutes }) => ({ code, label, durationMinutes })),
      })),
      services: groups.flatMap((g) => g.services).map(({ code, label, durationMinutes }) => ({ code, label, durationMinutes })),
      designers: activeItems(catalog.designers).map(({ code, label }) => ({ code, label })),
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
