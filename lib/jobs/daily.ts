import { NOTIFY } from '@/config/salon';
import { loadCatalog } from '@/lib/admin/catalog';
import { addDays, todayYmd } from '@/lib/booking/dates';
import { expireDueProposalIds, notifyStoreExpired } from '@/lib/booking/service';
import { prisma } from '@/lib/db';
import { buildReminderFlex } from '@/lib/line/flex/booking';
import { push } from '@/lib/line/send';

export interface DailyJobResult {
  date: string;
  remindersSent: number;
  proposalsExpired: number;
  webhookEventsDeleted: number;
}

/** 每天 18:00（台北）由 Vercel Cron 觸發；Hobby 方案只能每日一次 */
export async function runDailyJobs(now: Date = new Date()): Promise<DailyJobResult> {
  const today = todayYmd(now);
  const [remindersSent, proposalsExpired, webhookEventsDeleted] = await Promise.all([
    NOTIFY.reminder ? sendReminders(addDays(today, 1)) : Promise.resolve(0),
    expireProposals(now),
    cleanupWebhookEvents(now),
  ]);
  return { date: today, remindersSent, proposalsExpired, webhookEventsDeleted };
}

/** M9 隔日提醒 */
async function sendReminders(targetDate: string): Promise<number> {
  const bookings = await prisma.booking.findMany({
    where: { status: 'confirmed', confirmedDate: targetDate, reminderSentAt: null, customer: { isFollowing: true } },
  });
  let sent = 0;
  if (bookings.length === 0) return 0;
  const catalog = await loadCatalog();
  for (const b of bookings) {
    const message = buildReminderFlex(
      {
        id: b.id,
        confirmedDate: targetDate,
        confirmedStartTime: b.confirmedStartTime ?? '',
        confirmedDesigner: b.confirmedDesigner ?? b.designer,
        services: b.services,
        customerName: b.customerName,
      },
      catalog,
    );
    const ok = await push(b.lineUserId, [message], { template: 'M9_reminder', bookingId: b.id });
    if (ok) {
      await prisma.booking.update({ where: { id: b.id }, data: { reminderSentAt: new Date() } });
      sent++;
    }
  }
  return sent;
}

/** 替代時段逾期：proposed → expired，並通知店家 */
async function expireProposals(now: Date): Promise<number> {
  const ids = await expireDueProposalIds(now);
  if (ids.length > 0) await notifyStoreExpired(ids);
  return ids.length;
}

async function cleanupWebhookEvents(now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const r = await prisma.webhookEvent.deleteMany({ where: { receivedAt: { lt: cutoff } } });
  return r.count;
}
