import { randomBytes } from 'node:crypto';
import { activeItems, isActiveCode, type Catalog, type CatalogItem, type CatalogKind } from '@/lib/catalog';
import { isUniqueViolation, prisma } from '@/lib/db';
import { HttpError } from '@/lib/http';

const select = { id: true, code: true, label: true, sortOrder: true, isActive: true } as const;
const orderBy = [{ sortOrder: 'asc' as const }, { id: 'asc' as const }];

/** 全部項目（含停用），依排序；顯示名稱與後台維護都用這份 */
export async function loadCatalog(): Promise<Catalog> {
  const [services, designers] = await Promise.all([
    prisma.service.findMany({ select, orderBy }),
    prisma.designer.findMany({ select, orderBy }),
  ]);
  return { services, designers };
}

// ---------------------------------------------------------------------------
// 預約資料驗證（取代原本 zod enum 的檢查）
// ---------------------------------------------------------------------------

export function assertActiveServices(codes: readonly string[], catalog: Catalog): void {
  const bad = codes.filter((c) => !isActiveCode(catalog.services, c));
  if (bad.length > 0) throw new HttpError(400, '服務項目不在清單內，請重新選擇');
}

export function assertActiveDesigner(code: string | null | undefined, catalog: Catalog): void {
  if (code == null) return;
  if (!isActiveCode(catalog.designers, code)) throw new HttpError(400, '設計師不在清單內，請重新選擇');
}

// ---------------------------------------------------------------------------
// 後台維護（只有擁有者）：新增、改名、排序、停用／啟用；不提供刪除，舊預約才能對到名稱
// ---------------------------------------------------------------------------

const KIND_ZH: Record<CatalogKind, string> = { service: '服務項目', designer: '設計師' };

function cleanLabel(raw: string): string {
  const label = raw.replace(/\s+/g, ' ').trim();
  if (!label) throw new HttpError(400, '請填寫名稱');
  if (label.length > 20) throw new HttpError(400, '名稱最多 20 字');
  return label;
}

/** 兩張表結構相同；用這層把 kind 對到對應的表，型別維持一致 */
function repo(kind: CatalogKind) {
  type Patch = { label?: string; isActive?: boolean; sortOrder?: number };
  if (kind === 'service') {
    return {
      prefix: 's',
      findMany: () => prisma.service.findMany({ select, orderBy }),
      findById: (id: number) => prisma.service.findUnique({ where: { id }, select }),
      create: (data: { code: string; label: string; sortOrder: number }) => prisma.service.create({ data, select }),
      update: (id: number, data: Patch) => prisma.service.update({ where: { id }, data, select }),
    };
  }
  return {
    prefix: 'd',
    findMany: () => prisma.designer.findMany({ select, orderBy }),
    findById: (id: number) => prisma.designer.findUnique({ where: { id }, select }),
    create: (data: { code: string; label: string; sortOrder: number }) => prisma.designer.create({ data, select }),
    update: (id: number, data: Patch) => prisma.designer.update({ where: { id }, data, select }),
  };
}

export async function createCatalogItem(kind: CatalogKind, rawLabel: string): Promise<CatalogItem> {
  const label = cleanLabel(rawLabel);
  const r = repo(kind);
  const all = await r.findMany();
  if (all.some((x) => x.label === label)) throw new HttpError(409, `已經有同名的${KIND_ZH[kind]}`);
  const sortOrder = (all[all.length - 1]?.sortOrder ?? 0) + 1;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = `${r.prefix}_${randomBytes(4).toString('hex')}`;
    try {
      return await r.create({ code, label, sortOrder });
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
    }
  }
  throw new Error('無法產生唯一的代碼');
}

export interface CatalogPatch {
  label?: string;
  isActive?: boolean;
  move?: 'up' | 'down';
}

export async function updateCatalogItem(kind: CatalogKind, id: number, patch: CatalogPatch): Promise<CatalogItem> {
  const r = repo(kind);
  const item = await r.findById(id);
  if (!item) throw new HttpError(404, `找不到這個${KIND_ZH[kind]}`);
  const all = await r.findMany();
  const data: { label?: string; isActive?: boolean } = {};

  if (patch.label !== undefined) {
    const label = cleanLabel(patch.label);
    if (all.some((x) => x.id !== id && x.label === label)) throw new HttpError(409, `已經有同名的${KIND_ZH[kind]}`);
    data.label = label;
  }
  if (patch.isActive !== undefined) {
    if (!patch.isActive && item.isActive && activeItems(all).length <= 1) {
      throw new HttpError(409, kind === 'service' ? '至少要保留一個可選的服務項目' : '至少要保留一位可選的設計師');
    }
    data.isActive = patch.isActive;
  }
  if (patch.move) {
    const idx = all.findIndex((x) => x.id === id);
    const j = patch.move === 'up' ? idx - 1 : idx + 1;
    if (j >= 0 && j < all.length) {
      const reordered = [...all];
      [reordered[idx], reordered[j]] = [reordered[j], reordered[idx]];
      // 整組重新編號，避免歷史資料的 sortOrder 重複
      await prisma.$transaction(reordered.map((x, i) => r.update(x.id, { sortOrder: i + 1 })));
    }
  }
  if (Object.keys(data).length > 0) return r.update(id, data);
  return (await r.findById(id)) ?? item;
}
