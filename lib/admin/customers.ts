import { normalizePhone } from '@/lib/booking/schema';
import { prisma } from '@/lib/db';
import type { Prisma } from '@/lib/generated/prisma/client';

/** 後台「新增預約」挑選顧客用的精簡資料 */
export interface CustomerPick {
  lineUserId: string;
  displayName: string;
  pictureUrl: string;
  lastName: string;
  lastPhone: string;
  isFollowing: boolean;
  bookingCount: number;
  updatedAt: Date;
}

/**
 * 最近與官方帳號互動的顧客（加好友、傳訊息、送預約都會更新 updatedAt），
 * 可用 LINE 名稱、上次填的姓名或電話搜尋。
 */
export async function searchCustomers(q: string, limit = 50): Promise<CustomerPick[]> {
  const keyword = q.trim();
  const digits = normalizePhone(keyword);
  const where: Prisma.CustomerWhereInput = keyword
    ? {
        OR: [
          { displayName: { contains: keyword, mode: 'insensitive' } },
          { lastName: { contains: keyword, mode: 'insensitive' } },
          ...(/^\d{2,}$/.test(digits) ? [{ lastPhone: { contains: digits } }] : []),
        ],
      }
    : {};
  const rows = await prisma.customer.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
    take: limit,
    select: {
      lineUserId: true,
      displayName: true,
      pictureUrl: true,
      lastName: true,
      lastPhone: true,
      isFollowing: true,
      updatedAt: true,
      _count: { select: { bookings: true } },
    },
  });
  return rows.map((c) => ({
    lineUserId: c.lineUserId,
    displayName: c.displayName ?? '',
    pictureUrl: c.pictureUrl ?? '',
    lastName: c.lastName ?? '',
    lastPhone: c.lastPhone ?? '',
    isFollowing: c.isFollowing,
    bookingCount: c._count.bookings,
    updatedAt: c.updatedAt,
  }));
}
