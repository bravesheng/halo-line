import { prisma } from '@/lib/db';
import { adminUserIds, notifyUserIds } from '@/lib/env';
import { HttpError } from '@/lib/http';

export interface StaffEntry {
  id: number | null;
  lineUserId: string;
  name: string;
  source: 'env' | 'db';
  notifyNewBooking: boolean;
  isActive: boolean;
}

/** 環境變數裡的帳號是擁有者，可管理人員 */
export function isOwner(userId: string): boolean {
  return adminUserIds().includes(userId);
}

/** 可登入後台：擁有者 ∪ 資料庫中啟用的人員 */
export async function isAllowedAdmin(userId: string): Promise<boolean> {
  if (isOwner(userId)) return true;
  const row = await prisma.storeAdmin.findUnique({ where: { lineUserId: userId }, select: { isActive: true } });
  return row?.isActive === true;
}

/** 收「新預約申請」推播的帳號：環境變數設定 ∪ 資料庫中啟用且開啟通知的人員 */
export async function notifyTargets(): Promise<string[]> {
  const rows = await prisma.storeAdmin.findMany({
    where: { isActive: true, notifyNewBooking: true },
    select: { lineUserId: true },
  });
  return [...new Set([...notifyUserIds(), ...rows.map((r) => r.lineUserId)])];
}

export async function listStaff() {
  const [rows, customers] = await Promise.all([
    prisma.storeAdmin.findMany({ orderBy: { createdAt: 'asc' } }),
    prisma.customer.findMany({
      orderBy: { updatedAt: 'desc' },
      take: 50,
      select: { lineUserId: true, displayName: true, pictureUrl: true, updatedAt: true, isFollowing: true },
    }),
  ]);
  const dbByUser = new Map(rows.map((r) => [r.lineUserId, r]));
  const admins: StaffEntry[] = [
    ...adminUserIds().map((id) => ({
      id: null,
      lineUserId: id,
      name: customers.find((c) => c.lineUserId === id)?.displayName ?? '擁有者',
      source: 'env' as const,
      notifyNewBooking: notifyUserIds().includes(id),
      isActive: true,
    })),
    ...rows
      .filter((r) => !adminUserIds().includes(r.lineUserId))
      .map((r) => ({
        id: r.id,
        lineUserId: r.lineUserId,
        name: r.name,
        source: 'db' as const,
        notifyNewBooking: r.notifyNewBooking,
        isActive: r.isActive,
      })),
  ];
  const recentCustomers = customers.map((c) => ({
    lineUserId: c.lineUserId,
    displayName: c.displayName ?? '',
    pictureUrl: c.pictureUrl ?? '',
    updatedAt: c.updatedAt,
    isFollowing: c.isFollowing,
    isAdmin: adminUserIds().includes(c.lineUserId) || dbByUser.get(c.lineUserId)?.isActive === true,
  }));
  return { admins, recentCustomers };
}

export async function addStaff(
  input: { lineUserId: string; name: string; notifyNewBooking: boolean },
  createdBy: string,
) {
  if (!/^U[0-9a-f]{32}$/.test(input.lineUserId)) throw new HttpError(400, 'userId 格式錯誤（U 開頭共 33 字）');
  if (isOwner(input.lineUserId)) throw new HttpError(409, '這個帳號已是擁有者');
  const name = input.name.trim().slice(0, 30) || '店員';
  return prisma.storeAdmin.upsert({
    where: { lineUserId: input.lineUserId },
    create: { lineUserId: input.lineUserId, name, notifyNewBooking: input.notifyNewBooking, createdBy },
    update: { name, notifyNewBooking: input.notifyNewBooking, isActive: true },
  });
}

export async function updateStaff(id: number, patch: { notifyNewBooking?: boolean; isActive?: boolean; name?: string }) {
  const row = await prisma.storeAdmin.findUnique({ where: { id } });
  if (!row) throw new HttpError(404, '找不到人員');
  return prisma.storeAdmin.update({ where: { id }, data: patch });
}

export async function removeStaff(id: number) {
  const row = await prisma.storeAdmin.findUnique({ where: { id } });
  if (!row) throw new HttpError(404, '找不到人員');
  await prisma.storeAdmin.delete({ where: { id } });
}
