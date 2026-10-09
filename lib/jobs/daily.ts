import { NOTIFY, STORE } from '@/config/salon';
import { addDays, formatDateZh, todayYmd } from '@/lib/booking/dates';
import { designerLabel, serviceLabels } from '@/lib/booking/format';
import { prisma } from '@/lib/db';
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

/** M9 隔日提醒（Phase 1 改成 Flex 卡片） */
async function sendReminders(targetDate: string): Promise<number> {
  const bookings = await prisma.booking.findMany({
    where: { status: 'confirmed', confirmedDate: targetDate, reminderSentAt: null, customer: { isFollowing: true } },
  });
  let sent = 0;
  for (const b of bookings) {
    const text = [
      `提醒您：明天 ${formatDateZh(targetDate)} ${b.confirmedStartTime ?? ''} 在 ${STORE.shortName} 有預約。`,
      `設計師：${designerLabel(b.confirmedDesigner ?? b.designer)}`,
      `服務：${serviceLabels(b.services)}`,
      `地址：${STORE.address}`,
      `如需更改請來電 ${STORE.phones[0]}`,
    ].join('\n');
    const ok = await push(b.lineUserId, [{ type: 'text', text }], { template: 'M9_reminder', bookingId: b.id });
    if (ok) {
      await prisma.booking.update({ where: { id: b.id }, data: { reminderSentAt: new Date() } });
      sent++;
    }
  }
  return sent;
}

/** 替代時段逾期：proposed → expired（店長通知在 Phase 2 加上） */
async function expireProposals(now: Date): Promise<number> {
  const expired = await prisma.booking.findMany({
    where: { status: 'proposed', proposalExpiresAt: { lt: now } },
    select: { id: true },
  });
  for (const { id } of expired) {
    await prisma.$transaction([
      prisma.booking.update({ where: { id }, data: { status: 'expired' } }),
      prisma.bookingProposal.updateMany({ where: { bookingId: id, status: 'open' }, data: { status: 'void' } }),
      prisma.bookingEvent.create({ data: { bookingId: id, actor: 'system', action: 'proposal_expired' } }),
    ]);
  }
  return expired.length;
}

async function cleanupWebhookEvents(now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const r = await prisma.webhookEvent.deleteMany({ where: { receivedAt: { lt: cutoff } } });
  return r.count;
}
