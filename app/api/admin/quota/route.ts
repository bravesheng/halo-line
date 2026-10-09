import { QUOTA_WARN_THRESHOLD } from '@/config/salon';
import { requireAdmin } from '@/lib/admin/session';
import { withErrorHandling } from '@/lib/http';
import { lineClient } from '@/lib/line/client';

/** 本月 Push 用量（LINE 官方統計）與方案上限 */
export async function GET(req: Request) {
  return withErrorHandling(async () => {
    await requireAdmin(req);
    const [quota, consumption] = await Promise.all([
      lineClient().getMessageQuota(),
      lineClient().getMessageQuotaConsumption(),
    ]);
    return Response.json({
      limit: quota.type === 'limited' ? quota.value : null,
      used: consumption.totalUsage,
      warnAt: QUOTA_WARN_THRESHOLD,
    });
  });
}
