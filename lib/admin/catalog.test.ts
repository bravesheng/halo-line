import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const { prisma } = await import('@/lib/db');
const {
  assertActiveDesigner,
  assertActiveServices,
  createCatalogItem,
  createCategory,
  createDesigner,
  loadCatalog,
  updateCategory,
  updateDesigner,
  updateService,
} = await import('@/lib/admin/catalog');
const { selectableServices, serviceGroups } = await import('@/lib/catalog');
const { ensureTestCatalog } = await import('@/lib/booking/test-catalog');

/** 本檔建立的項目都用這些前綴（與其他測試共用的「測試用大項」不同），結束時刪掉 */
const TAG = '測試用';
const CAT = 'CAT測試大項';
const ITEM = 'ITEM測試細項';
const SEED_CATEGORIES = ['洗髮', '剪髮', '染髮', '護髮', '頭皮護理'];

async function cleanup() {
  await prisma.service.deleteMany({ where: { label: { startsWith: ITEM } } });
  await prisma.serviceCategory.deleteMany({ where: { label: { startsWith: CAT } } });
  await prisma.designer.deleteMany({ where: { label: { startsWith: TAG } } });
}

describe('服務大項／細項與設計師清單（整合測試，使用本機資料庫）', () => {
  beforeAll(async () => {
    await cleanup();
    await ensureTestCatalog();
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  it('改版 migration：原本的服務變成大項、舊細項停用且不屬於任何大項，只供歷史預約顯示名稱', async () => {
    const c = await loadCatalog();
    expect(c.categories.filter((x) => SEED_CATEGORIES.includes(x.label)).map((x) => x.label)).toEqual(SEED_CATEGORIES);
    // treatment／scalp 沒有被測試掛回大項，應維持改版後的狀態
    const legacy = c.services.filter((s) => ['treatment', 'scalp'].includes(s.code));
    expect(legacy).toHaveLength(2);
    expect(legacy.every((s) => !s.isActive && s.categoryId === null)).toBe(true);
    expect(selectableServices(c).some((s) => s.code === 'scalp')).toBe(false);
    // 舊項目仍能查到名稱（給歷史預約用），但不能編輯
    await expect(updateService(legacy[0].id, { label: 'x' })).rejects.toThrow(/找不到/);
  });

  it('大項：新增、同名檢查、改名、排序', async () => {
    const a = await createCategory(` ${CAT}A `);
    expect(a.label).toBe(`${CAT}A`);
    await expect(createCategory(`${CAT}A`)).rejects.toThrow(/同名/);
    const b = await createCategory(`${CAT}B`);
    expect((await updateCategory(a.id, { label: `${CAT}A2` })).label).toBe(`${CAT}A2`);

    let ids = (await loadCatalog()).categories.map((c) => c.id);
    expect(ids.slice(-2)).toEqual([a.id, b.id]);
    await updateCategory(b.id, { move: 'up' });
    ids = (await loadCatalog()).categories.map((c) => c.id);
    expect(ids.slice(-2)).toEqual([b.id, a.id]);
    await updateCategory(b.id, { move: 'down' });
    ids = (await loadCatalog()).categories.map((c) => c.id);
    expect(ids.slice(-2)).toEqual([a.id, b.id]);
    await expect(updateCategory(999999, { label: 'x' })).rejects.toThrow(/找不到/);
  });

  it('細項：一定要有大項；新增、同名、改名、排序、搬到別的大項', async () => {
    const cats = (await loadCatalog()).categories;
    const catA = cats.find((c) => c.label === `${CAT}A2`)!;
    const catB = cats.find((c) => c.label === `${CAT}B`)!;
    await expect(createCatalogItem('service', `${ITEM}1`)).rejects.toThrow(/請選擇細項所屬的大項/);
    await expect(createCatalogItem('service', `${ITEM}1`, 999999)).rejects.toThrow(/找不到這個大項/);

    const s1 = await createCatalogItem('service', `${ITEM}1`, catA.id);
    const s2 = await createCatalogItem('service', `${ITEM}2`, catA.id);
    expect(s1.code).toMatch(/^s_[0-9a-f]{8}$/);
    await expect(createCatalogItem('service', `${ITEM}1`, catA.id)).rejects.toThrow(/同名/);
    // 不同大項可以同名
    const s3 = await createCatalogItem('service', `${ITEM}1`, catB.id);

    let groups = serviceGroups(await loadCatalog());
    expect(groups.find((g) => g.category.id === catA.id)?.services.map((s) => s.id)).toEqual([s1.id, s2.id]);
    await updateService(s2.id, { move: 'up' });
    groups = serviceGroups(await loadCatalog());
    expect(groups.find((g) => g.category.id === catA.id)?.services.map((s) => s.id)).toEqual([s2.id, s1.id]);

    expect((await updateService(s1.id, { label: `${ITEM}1改` })).label).toBe(`${ITEM}1改`);

    // 搬到 B：排在 B 的最後
    await updateService(s1.id, { categoryId: catB.id });
    groups = serviceGroups(await loadCatalog());
    expect(groups.find((g) => g.category.id === catB.id)?.services.map((s) => s.id)).toEqual([s3.id, s1.id]);
    expect(groups.find((g) => g.category.id === catA.id)?.services.map((s) => s.id)).toEqual([s2.id]);
  });

  it('停用大項後底下細項不可選；停用後若沒有任何可選細項會被擋', async () => {
    const catalog = await loadCatalog();
    const catA = catalog.categories.find((c) => c.label === `${CAT}A2`)!;
    const s2 = catalog.services.find((s) => s.label === `${ITEM}2`)!;
    expect(() => assertActiveServices([s2.code], catalog)).not.toThrow();

    await updateCategory(catA.id, { isActive: false });
    const after = await loadCatalog();
    expect(() => assertActiveServices([s2.code], after)).toThrow(/服務項目不在清單內/);
    expect(serviceGroups(after).some((g) => g.category.id === catA.id)).toBe(false);
    await updateCategory(catA.id, { isActive: true });

    // 把其他啟用的大項都暫時停掉，只剩 A，再停 A 應該被擋；停 A 底下唯一的細項也被擋
    const others = (await loadCatalog()).categories.filter((c) => c.isActive && c.id !== catA.id);
    try {
      for (const c of others) await updateCategory(c.id, { isActive: false });
      await expect(updateCategory(catA.id, { isActive: false })).rejects.toThrow(/至少要保留一個可選的服務細項/);
      await expect(updateService(s2.id, { isActive: false })).rejects.toThrow(/至少要保留一個可選的服務細項/);
    } finally {
      for (const c of others) await updateCategory(c.id, { isActive: true });
    }
  });

  it('設計師：新增、改名、排序、至少保留一位可選', async () => {
    const d = await createDesigner(`${TAG} Amy`);
    expect(d.code).toMatch(/^d_[0-9a-f]{8}$/);
    await expect(createDesigner(`${TAG} Amy`)).rejects.toThrow(/同名/);
    expect((await updateDesigner(d.id, { label: `${TAG} Amy2` })).label).toBe(`${TAG} Amy2`);
    const others = (await loadCatalog()).designers.filter((x) => x.isActive && x.id !== d.id);
    try {
      for (const x of others) await updateDesigner(x.id, { isActive: false });
      await expect(updateDesigner(d.id, { isActive: false })).rejects.toThrow(/至少要保留一位/);
    } finally {
      for (const x of others) await updateDesigner(x.id, { isActive: true });
    }
    const c = await loadCatalog();
    expect(() => assertActiveDesigner(null, c)).not.toThrow();
    expect(() => assertActiveDesigner('gavin', c)).not.toThrow();
    expect(() => assertActiveDesigner('nobody', c)).toThrow(/設計師不在清單內/);
    await expect(updateDesigner(999999, { label: 'x' })).rejects.toThrow(/找不到/);
  });
});
