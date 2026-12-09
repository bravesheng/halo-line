import { randomBytes } from 'node:crypto';
import {
  SERVICE_DURATION_MAX_MINUTES,
  SERVICE_DURATION_MIN_MINUTES,
  activeItems,
  isActiveCode,
  isSelectableService,
  selectableServices,
  type Catalog,
  type CatalogItem,
  type CatalogKind,
  type ServiceCategory,
  type ServiceItem,
} from '@/lib/catalog';
import { isUniqueViolation, prisma } from '@/lib/db';
import { HttpError } from '@/lib/http';

const itemSelect = { id: true, code: true, label: true, sortOrder: true, isActive: true } as const;
const serviceSelect = { ...itemSelect, categoryId: true, durationMinutes: true } as const;
const categorySelect = { id: true, label: true, sortOrder: true, isActive: true } as const;
const orderBy = [{ sortOrder: 'asc' as const }, { id: 'asc' as const }];

/** 全部大項、細項（含停用與舊項目）與設計師，依排序；顯示名稱與後台維護都用這份 */
export async function loadCatalog(): Promise<Catalog> {
  const [categories, services, designers] = await Promise.all([
    prisma.serviceCategory.findMany({ select: categorySelect, orderBy }),
    prisma.service.findMany({ select: serviceSelect, orderBy }),
    prisma.designer.findMany({ select: itemSelect, orderBy }),
  ]);
  return { categories, services, designers };
}

// ---------------------------------------------------------------------------
// 預約資料驗證（取代原本 zod enum 的檢查）
// ---------------------------------------------------------------------------

export function assertActiveServices(codes: readonly string[], catalog: Catalog): void {
  const bad = codes.filter((c) => !isSelectableService(catalog, c));
  if (bad.length > 0) throw new HttpError(400, '服務項目不在清單內，請重新選擇');
}

export function assertActiveDesigner(code: string | null | undefined, catalog: Catalog): void {
  if (code == null) return;
  if (!isActiveCode(catalog.designers, code)) throw new HttpError(400, '設計師不在清單內，請重新選擇');
}

// ---------------------------------------------------------------------------
// 後台維護：新增、改名、排序、停用／啟用；不提供刪除，舊預約才能對到名稱
// ---------------------------------------------------------------------------

function cleanLabel(raw: string): string {
  const label = raw.replace(/\s+/g, ' ').trim();
  if (!label) throw new HttpError(400, '請填寫名稱');
  if (label.length > 20) throw new HttpError(400, '名稱最多 20 字');
  return label;
}

function newCode(prefix: string): string {
  return `${prefix}_${randomBytes(4).toString('hex')}`;
}

/** 把 list 內 id 的項目往上／下移一格，回傳重新編號後的順序；在邊界時回傳 null */
function moved<T extends { id: number }>(list: T[], id: number, dir: 'up' | 'down'): T[] | null {
  const idx = list.findIndex((x) => x.id === id);
  const j = dir === 'up' ? idx - 1 : idx + 1;
  if (idx < 0 || j < 0 || j >= list.length) return null;
  const out = [...list];
  [out[idx], out[j]] = [out[j], out[idx]];
  return out;
}

/**
 * 停用大項或細項前的保護：原本有可選細項的話，改完至少要剩一個。
 * 剛改版、店家還沒建立細項時（原本就沒有可選的）不擋，否則什麼都不能動。
 */
function assertStillSelectable(before: Catalog, after: Catalog): void {
  if (selectableServices(before).length > 0 && selectableServices(after).length === 0) {
    throw new HttpError(409, '至少要保留一個可選的服務細項');
  }
}

// ---- 大項 ----

export async function createCategory(rawLabel: string): Promise<ServiceCategory> {
  const label = cleanLabel(rawLabel);
  const all = await prisma.serviceCategory.findMany({ select: categorySelect, orderBy });
  if (all.some((c) => c.label === label)) throw new HttpError(409, '已經有同名的大項');
  const sortOrder = (all[all.length - 1]?.sortOrder ?? 0) + 1;
  return prisma.serviceCategory.create({ data: { label, sortOrder }, select: categorySelect });
}

export interface CategoryPatch {
  label?: string;
  isActive?: boolean;
  move?: 'up' | 'down';
}

export async function updateCategory(id: number, patch: CategoryPatch): Promise<ServiceCategory> {
  const catalog = await loadCatalog();
  const category = catalog.categories.find((c) => c.id === id);
  if (!category) throw new HttpError(404, '找不到這個大項');
  const data: { label?: string; isActive?: boolean } = {};

  if (patch.label !== undefined) {
    const label = cleanLabel(patch.label);
    if (catalog.categories.some((c) => c.id !== id && c.label === label)) throw new HttpError(409, '已經有同名的大項');
    data.label = label;
  }
  if (patch.isActive !== undefined) {
    if (!patch.isActive && category.isActive) {
      const after: Catalog = { ...catalog, categories: catalog.categories.map((c) => (c.id === id ? { ...c, isActive: false } : c)) };
      assertStillSelectable(catalog, after);
    }
    data.isActive = patch.isActive;
  }
  if (patch.move) {
    const reordered = moved(catalog.categories, id, patch.move);
    if (reordered) {
      await prisma.$transaction(reordered.map((c, i) => prisma.serviceCategory.update({ where: { id: c.id }, data: { sortOrder: i + 1 } })));
    }
  }
  if (Object.keys(data).length > 0) return prisma.serviceCategory.update({ where: { id }, data, select: categorySelect });
  return (await prisma.serviceCategory.findUnique({ where: { id }, select: categorySelect })) ?? category;
}

/** 刪除大項：底下不能還有細項（含停用的） */
export async function deleteCategory(id: number): Promise<void> {
  const category = await prisma.serviceCategory.findUnique({ where: { id }, select: { id: true } });
  if (!category) throw new HttpError(404, '找不到這個大項');
  const count = await prisma.service.count({ where: { categoryId: id } });
  if (count > 0) throw new HttpError(409, `這個大項底下還有 ${count} 個細項，請先刪除或搬走細項`);
  await prisma.serviceCategory.delete({ where: { id } });
}

// ---- 細項（一定屬於某個大項） ----

function cleanDuration(raw: number | null | undefined): number | null {
  if (raw === undefined || raw === null) return null;
  if (!Number.isInteger(raw) || raw < SERVICE_DURATION_MIN_MINUTES || raw > SERVICE_DURATION_MAX_MINUTES) {
    throw new HttpError(400, `參考時間需為 ${SERVICE_DURATION_MIN_MINUTES}～${SERVICE_DURATION_MAX_MINUTES} 之間的整數分鐘`);
  }
  return raw;
}

export async function createService(
  rawLabel: string,
  categoryId: number,
  rawDuration?: number | null,
): Promise<ServiceItem> {
  const label = cleanLabel(rawLabel);
  const durationMinutes = cleanDuration(rawDuration);
  const category = await prisma.serviceCategory.findUnique({ where: { id: categoryId }, select: categorySelect });
  if (!category) throw new HttpError(404, '找不到這個大項');
  const siblings = await prisma.service.findMany({ where: { categoryId }, select: serviceSelect, orderBy });
  if (siblings.some((s) => s.label === label)) throw new HttpError(409, '這個大項底下已經有同名的細項');
  const sortOrder = (siblings[siblings.length - 1]?.sortOrder ?? 0) + 1;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await prisma.service.create({
        data: { code: newCode('s'), label, durationMinutes, sortOrder, categoryId },
        select: serviceSelect,
      });
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
    }
  }
  throw new Error('無法產生唯一的代碼');
}

export interface ServicePatch {
  label?: string;
  isActive?: boolean;
  move?: 'up' | 'down';
  /** 搬到另一個大項（會排在該大項最後） */
  categoryId?: number;
  /** 參考時間（分鐘）；傳 null 代表清除參考時間 */
  durationMinutes?: number | null;
}

export async function updateService(id: number, patch: ServicePatch): Promise<ServiceItem> {
  const catalog = await loadCatalog();
  const item = catalog.services.find((s) => s.id === id);
  // 改版前的舊項目（沒有大項）只供歷史預約顯示，不開放編輯
  if (!item || item.categoryId === null) throw new HttpError(404, '找不到這個細項');
  const data: {
    label?: string;
    isActive?: boolean;
    categoryId?: number;
    sortOrder?: number;
    durationMinutes?: number | null;
  } = {};
  let targetCategoryId = item.categoryId;

  if (patch.categoryId !== undefined && patch.categoryId !== item.categoryId) {
    if (!catalog.categories.some((c) => c.id === patch.categoryId)) throw new HttpError(404, '找不到要搬去的大項');
    targetCategoryId = patch.categoryId;
    const siblings = catalog.services.filter((s) => s.categoryId === patch.categoryId);
    data.categoryId = patch.categoryId;
    data.sortOrder = (siblings[siblings.length - 1]?.sortOrder ?? 0) + 1;
  }
  if (patch.label !== undefined) {
    const label = cleanLabel(patch.label);
    if (catalog.services.some((s) => s.id !== id && s.categoryId === targetCategoryId && s.label === label)) {
      throw new HttpError(409, '這個大項底下已經有同名的細項');
    }
    data.label = label;
  }
  if (patch.durationMinutes !== undefined) {
    data.durationMinutes = cleanDuration(patch.durationMinutes);
  }
  if (patch.isActive !== undefined) {
    if (!patch.isActive && item.isActive) {
      const after: Catalog = { ...catalog, services: catalog.services.map((s) => (s.id === id ? { ...s, isActive: false } : s)) };
      assertStillSelectable(catalog, after);
    }
    data.isActive = patch.isActive;
  }
  if (patch.move) {
    const siblings = catalog.services.filter((s) => s.categoryId === item.categoryId);
    const reordered = moved(siblings, id, patch.move);
    if (reordered) {
      await prisma.$transaction(reordered.map((s, i) => prisma.service.update({ where: { id: s.id }, data: { sortOrder: i + 1 } })));
    }
  }
  if (Object.keys(data).length > 0) return prisma.service.update({ where: { id }, data, select: serviceSelect });
  return (await prisma.service.findUnique({ where: { id }, select: serviceSelect })) ?? item;
}

/** 刪除細項：只有沒被任何預約用過的才能刪，用過的請改用停用（舊預約要靠它顯示名稱） */
export async function deleteService(id: number): Promise<void> {
  const catalog = await loadCatalog();
  const item = catalog.services.find((s) => s.id === id);
  if (!item || item.categoryId === null) throw new HttpError(404, '找不到這個細項');
  const used = await prisma.booking.count({ where: { services: { has: item.code } } });
  if (used > 0) throw new HttpError(409, `已有 ${used} 筆預約用過「${item.label}」，無法刪除；請改用「停用」`);
  const after: Catalog = { ...catalog, services: catalog.services.filter((s) => s.id !== id) };
  assertStillSelectable(catalog, after);
  await prisma.service.delete({ where: { id } });
}

// ---- 設計師 ----

export async function createDesigner(rawLabel: string): Promise<CatalogItem> {
  const label = cleanLabel(rawLabel);
  const all = await prisma.designer.findMany({ select: itemSelect, orderBy });
  if (all.some((d) => d.label === label)) throw new HttpError(409, '已經有同名的設計師');
  const sortOrder = (all[all.length - 1]?.sortOrder ?? 0) + 1;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await prisma.designer.create({ data: { code: newCode('d'), label, sortOrder }, select: itemSelect });
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
    }
  }
  throw new Error('無法產生唯一的代碼');
}

export interface DesignerPatch {
  label?: string;
  isActive?: boolean;
  move?: 'up' | 'down';
}

export async function updateDesigner(id: number, patch: DesignerPatch): Promise<CatalogItem> {
  const all = await prisma.designer.findMany({ select: itemSelect, orderBy });
  const item = all.find((d) => d.id === id);
  if (!item) throw new HttpError(404, '找不到這位設計師');
  const data: { label?: string; isActive?: boolean } = {};

  if (patch.label !== undefined) {
    const label = cleanLabel(patch.label);
    if (all.some((d) => d.id !== id && d.label === label)) throw new HttpError(409, '已經有同名的設計師');
    data.label = label;
  }
  if (patch.isActive !== undefined) {
    if (!patch.isActive && item.isActive && activeItems(all).length <= 1) throw new HttpError(409, '至少要保留一位可選的設計師');
    data.isActive = patch.isActive;
  }
  if (patch.move) {
    const reordered = moved(all, id, patch.move);
    if (reordered) {
      await prisma.$transaction(reordered.map((d, i) => prisma.designer.update({ where: { id: d.id }, data: { sortOrder: i + 1 } })));
    }
  }
  if (Object.keys(data).length > 0) return prisma.designer.update({ where: { id }, data, select: itemSelect });
  return (await prisma.designer.findUnique({ where: { id }, select: itemSelect })) ?? item;
}

/** 刪除設計師：沒被任何預約（含替代時段）用過的才能刪 */
export async function deleteDesigner(id: number): Promise<void> {
  const all = await prisma.designer.findMany({ select: itemSelect, orderBy });
  const item = all.find((d) => d.id === id);
  if (!item) throw new HttpError(404, '找不到這位設計師');
  const [inBookings, inProposals] = await Promise.all([
    prisma.booking.count({ where: { OR: [{ designer: item.code }, { confirmedDesigner: item.code }] } }),
    prisma.bookingProposal.count({ where: { designer: item.code } }),
  ]);
  if (inBookings + inProposals > 0) {
    throw new HttpError(409, `已有 ${inBookings + inProposals} 筆預約指定過「${item.label}」，無法刪除；請改用「停用」`);
  }
  if (item.isActive && activeItems(all).length <= 1) throw new HttpError(409, '至少要保留一位可選的設計師');
  await prisma.designer.delete({ where: { id } });
}

// ---- 給 API route 用的統一入口 ----

export type CatalogPatch = ServicePatch & DesignerPatch;

export async function createCatalogItem(
  kind: 'service',
  label: string,
  categoryId?: number,
  durationMinutes?: number | null,
): Promise<ServiceItem>;
export async function createCatalogItem(kind: 'designer', label: string): Promise<CatalogItem>;
export async function createCatalogItem(
  kind: CatalogKind,
  label: string,
  categoryId?: number,
  durationMinutes?: number | null,
): Promise<CatalogItem>;
export async function createCatalogItem(
  kind: CatalogKind,
  label: string,
  categoryId?: number,
  durationMinutes?: number | null,
): Promise<CatalogItem> {
  if (kind === 'service') {
    if (categoryId === undefined) throw new HttpError(400, '請選擇細項所屬的大項');
    return createService(label, categoryId, durationMinutes);
  }
  return createDesigner(label);
}

export async function updateCatalogItem(kind: CatalogKind, id: number, patch: CatalogPatch): Promise<CatalogItem> {
  return kind === 'service' ? updateService(id, patch) : updateDesigner(id, patch);
}

export async function deleteCatalogItem(kind: CatalogKind, id: number): Promise<void> {
  return kind === 'service' ? deleteService(id) : deleteDesigner(id);
}
