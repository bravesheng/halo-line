/**
 * 服務（大項＋細項）與設計師清單（存資料庫，後台可維護）。
 * 這個檔案不碰資料庫，前後端都可以引用；讀取與修改在 lib/admin/catalog.ts。
 */

export type CatalogKind = 'service' | 'designer';

export interface CatalogItem {
  id: number;
  code: string;
  label: string;
  sortOrder: number;
  isActive: boolean;
}

/** 服務細項；categoryId 為 null 的是改版前的舊項目，只供歷史預約顯示名稱 */
export interface ServiceItem extends CatalogItem {
  categoryId: number | null;
}

/** 服務大項（分類） */
export interface ServiceCategory {
  id: number;
  label: string;
  sortOrder: number;
  isActive: boolean;
}

export interface Catalog {
  categories: ServiceCategory[];
  services: ServiceItem[];
  designers: CatalogItem[];
}

export const EMPTY_CATALOG: Catalog = { categories: [], services: [], designers: [] };

/** 目前可選的項目（停用的不列） */
export function activeItems<T extends { isActive: boolean }>(items: readonly T[]): T[] {
  return items.filter((i) => i.isActive);
}

/** 以 code 找名稱；找不到（例如資料被改過）時回傳 code 本身，避免顯示成空白 */
export function codeLabel(items: readonly CatalogItem[], code: string): string {
  return items.find((i) => i.code === code)?.label ?? code;
}

/** 設計師是否可選 */
export function isActiveCode(items: readonly CatalogItem[], code: string): boolean {
  return items.some((i) => i.code === code && i.isActive);
}

export interface ServiceGroup {
  category: ServiceCategory;
  services: ServiceItem[];
}

/**
 * 依大項分組的細項。預設只列可選的（大項啟用、細項啟用）；
 * includeInactive 時列出全部大項與其底下全部細項（後台設定頁用）。
 * 改版前沒有大項的舊項目一律不列。
 */
export function serviceGroups(catalog: Catalog, opts: { includeInactive?: boolean } = {}): ServiceGroup[] {
  const categories = opts.includeInactive ? catalog.categories : activeItems(catalog.categories);
  return categories.map((category) => ({
    category,
    services: catalog.services.filter((s) => s.categoryId === category.id && (opts.includeInactive || s.isActive)),
  }));
}

/** 顧客與店家目前可以選的細項（依大項、細項排序） */
export function selectableServices(catalog: Catalog): ServiceItem[] {
  return serviceGroups(catalog).flatMap((g) => g.services);
}

export function isSelectableService(catalog: Catalog, code: string): boolean {
  return selectableServices(catalog).some((s) => s.code === code);
}
