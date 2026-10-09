import { prisma } from '@/lib/db';
import { withErrorHandling } from '@/lib/http';
import { requireLiffUser } from '@/lib/liff/auth';

/** LIFF 身分驗證測試點；Phase 1 的表單會用它預填姓名與電話 */
export async function GET(req: Request) {
  return withErrorHandling(async () => {
    const user = await requireLiffUser(req);
    const customer = await prisma.customer.upsert({
      where: { lineUserId: user.userId },
      create: { lineUserId: user.userId, displayName: user.name, pictureUrl: user.picture },
      update: { displayName: user.name, pictureUrl: user.picture },
    });
    return Response.json({
      userId: user.userId,
      displayName: customer.displayName,
      lastName: customer.lastName,
      lastPhone: customer.lastPhone,
    });
  });
}
