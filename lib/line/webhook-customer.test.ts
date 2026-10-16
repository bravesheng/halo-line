import type { webhook } from '@line/bot-sdk';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// 不真的呼叫 LINE：個人資料回固定值，並記錄呼叫次數
const getProfile = vi.fn(async () => ({ userId: 'x', displayName: '互動測試', pictureUrl: 'https://example.com/p.png' }));
vi.mock('@/lib/line/client', () => ({ lineClient: () => ({ getProfile, showLoadingAnimation: vi.fn(async () => undefined) }) }));
vi.mock('@/lib/line/send', () => ({ push: vi.fn(async () => true), reply: vi.fn(async () => true) }));
vi.mock('@/lib/push/web-push', () => ({
  sendToStaff: vi.fn(async () => ({ sent: 0, failed: 0, removed: 0 })),
  sendToUser: vi.fn(async () => ({ sent: 0, failed: 0, removed: 0 })),
  isWebPushConfigured: () => true,
}));

const { prisma } = await import('@/lib/db');
const { touchCustomer } = await import('@/lib/line/webhook-handler');

const USER = `U${'e'.repeat(32)}`;
const OTHER = `U${'f'.repeat(32)}`;
const fromUser = (userId: string): { source: webhook.Source } => ({ source: { type: 'user', userId } as webhook.UserSource });

async function cleanup() {
  await prisma.customer.deleteMany({ where: { lineUserId: { in: [USER, OTHER] } } });
}

describe('顧客互動即建檔（整合測試，使用本機資料庫）', () => {
  beforeAll(cleanup);
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  it('一對一訊息：第一次建檔並向 LINE 查名稱；一天內再互動不重複查', async () => {
    await touchCustomer(fromUser(USER));
    expect(getProfile).toHaveBeenCalledTimes(1);
    const c = await prisma.customer.findUnique({ where: { lineUserId: USER } });
    expect(c?.displayName).toBe('互動測試');
    expect(c?.isFollowing).toBe(true);

    await touchCustomer(fromUser(USER));
    await touchCustomer(fromUser(USER));
    expect(getProfile).toHaveBeenCalledTimes(1);
  });

  it('超過一天沒更新，或先前標記為已封鎖，再互動時會重新查名稱並恢復為好友', async () => {
    await prisma.customer.update({
      where: { lineUserId: USER },
      data: { isFollowing: false, updatedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) },
    });
    getProfile.mockClear();
    await touchCustomer(fromUser(USER));
    expect(getProfile).toHaveBeenCalledTimes(1);
    expect((await prisma.customer.findUnique({ where: { lineUserId: USER } }))?.isFollowing).toBe(true);
  });

  it('群組內的發言不建檔（不一定是好友）', async () => {
    getProfile.mockClear();
    await touchCustomer({ source: { type: 'group', groupId: 'Cgroup', userId: OTHER } as webhook.GroupSource });
    expect(await prisma.customer.findUnique({ where: { lineUserId: OTHER } })).toBeNull();
    await touchCustomer({});
    expect(getProfile).not.toHaveBeenCalled();
  });
});
