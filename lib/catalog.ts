/**
 * 服務項目與設計師清單（存資料庫，後台擁有者可維護）。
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

export interface Catalog {
  services: CatalogItem[];
  designers: CatalogItem[];
}

export const EMPTY_CATALOG: Catalog = { services: [], designers: [] };

/** 目前可選的項目（停用的不列） */
export function activeItems(items: readonly CatalogItem[]): CatalogItem[] {
  return items.filter((i) => i.isActive);
}

/** 以 code 找名稱；找不到（例如資料被改過）時回傳 code 本身，避免顯示成空白 */
export function codeLabel(items: readonly CatalogItem[], code: string): string {
  return items.find((i) => i.code === code)?.label ?? code;
}

export function isActiveCode(items: readonly CatalogItem[], code: string): boolean {
  return items.some((i) => i.code === code && i.isActive);
}
