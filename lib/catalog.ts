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

/** 服務細項參考時間（分鐘）的允許範圍 */
export const SERVICE_DURATION_MIN_MINUTES = 1;
export const SERVICE_DURATION_MAX_MINUTES = 600;

/** 服務細項；categoryId 為 null 的是改版前的舊項目，只供歷史預約顯示名稱 */
export interface ServiceItem extends CatalogItem {
  categoryId: number | null;
  /** 參考時間（分鐘，選填） */
  durationMinutes: number | null;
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

/** 預約表單與後台細項按鈕文字：有填參考時間時顯示「名稱 · 30分」 */
export function serviceChipLabel(service: { label: string; durationMinutes?: number | null }): string {
  return service.durationMinutes && service.durationMinutes > 0
    ? `${service.label} · ${service.durationMinutes}分`
    : service.label;
}

/** 加總所選服務的參考分鐘數；未填參考時間或找不到的項目不計入 */
export function sumServiceDuration(
  codes: readonly string[],
  services: ReadonlyArray<{ code: string; durationMinutes?: number | null }>,
): number {
  const byCode = new Map(services.map((s) => [s.code, s.durationMinutes]));
  let total = 0;
  for (const code of new Set(codes)) {
    const m = byCode.get(code);
    if (m && m > 0) total += m;
  }
  return total;
}

/** 分鐘數轉為中文時長（例如 30 →「30 分鐘」、60 →「1 小時」、90 →「1 小時 30 分鐘」） */
export function formatDurationZh(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '';
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} 分鐘`;
  if (m === 0) return `${h} 小時`;
  return `${h} 小時 ${m} 分鐘`;
}

/** 帶「約」的參考時長（例如「約 1 小時 30 分鐘」）；0 分鐘時回空字串 */
export function formatApproxDurationZh(minutes: number): string {
  const text = formatDurationZh(minutes);
  return text ? `約 ${text}` : '';
}

/**
 * 表單常態顯示的預估總時間文字：
 * - 尚未點選任何細項 →「尚未選擇」
 * - 已選細項且加總 > 0 →「約 X 小時 Y 分鐘」
 * - 已選細項但皆未設參考時間 →「依現場髮況評估」
 */
export function displayEstimatedDuration(
  codes: readonly string[],
  services: ReadonlyArray<{ code: string; durationMinutes?: number | null }>,
): string {
  if (codes.length === 0) return '尚未選擇';
  return formatApproxDurationZh(sumServiceDuration(codes, services)) || '依現場髮況評估';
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
