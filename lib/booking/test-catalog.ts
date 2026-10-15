import { prisma } from '@/lib/db';

/**
 * 整合測試用：確保有一個啟用的「測試用大項」，wash／cut／color 掛在底下並啟用，gavin／yoco 啟用。
 * 改版後 migration 會把原本的服務停用並脫離大項，測試資料得自己掛回去；
 * 後台設定頁或其他測試也可能停用這些項目，所以每個測試檔開始前都還原一次。
 */
export const TEST_CATEGORY_LABEL = '測試用大項';

export async function ensureTestCatalog(): Promise<void> {
  let category = await prisma.serviceCategory.findFirst({ where: { label: TEST_CATEGORY_LABEL } });
  if (!category) category = await prisma.serviceCategory.create({ data: { label: TEST_CATEGORY_LABEL, sortOrder: 999 } });
  else if (!category.isActive) await prisma.serviceCategory.update({ where: { id: category.id }, data: { isActive: true } });
  await prisma.service.updateMany({
    where: { code: { in: ['wash', 'cut', 'color'] } },
    data: { isActive: true, categoryId: category.id },
  });
  await prisma.designer.updateMany({ where: { code: { in: ['gavin', 'yoco'] } }, data: { isActive: true } });
}
