import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const { prisma } = await import('@/lib/db');
const { assertActiveDesigner, assertActiveServices, createCatalogItem, loadCatalog, updateCatalogItem } = await import('@/lib/admin/catalog');

/** 測試建立的項目都用這個前綴，結束時刪掉 */
const TAG = '測試用';
const SEED_SERVICES = ['wash', 'cut', 'color', 'treatment', 'scalp'];

async function cleanup() {
  await prisma.service.deleteMany({ where: { label: { startsWith: TAG } } });
  await prisma.designer.deleteMany({ where: { label: { startsWith: TAG } } });
}

describe('服務項目與設計師清單（整合測試，使用本機資料庫）', () => {
  beforeAll(cleanup);
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  it('初始資料來自 migration：五項服務依序、兩位設計師', async () => {
    const c = await loadCatalog();
    expect(c.services.filter((s) => SEED_SERVICES.includes(s.code)).map((s) => s.code)).toEqual(SEED_SERVICES);
    expect(c.designers.map((d) => d.code)).toEqual(expect.arrayContaining(['gavin', 'yoco']));
    expect(c.services.every((s) => s.isActive)).toBe(true);
  });

  it('新增、同名檢查、改名、停用／啟用', async () => {
    const a = await createCatalogItem('service', ` ${TAG}  燙髮 `);
    expect(a.label).toBe(`${TAG} 燙髮`);
    expect(a.code).toMatch(/^s_[0-9a-f]{8}$/);
    expect(a.isActive).toBe(true);
    await expect(createCatalogItem('service', `${TAG} 燙髮`)).rejects.toThrow(/同名/);
    await expect(createCatalogItem('service', '   ')).rejects.toThrow(/請填寫名稱/);
    await expect(createCatalogItem('service', 'x'.repeat(21))).rejects.toThrow(/最多 20 字/);

    const renamed = await updateCatalogItem('service', a.id, { label: `${TAG} 燙髮（新）` });
    expect(renamed.label).toBe(`${TAG} 燙髮（新）`);

    expect((await updateCatalogItem('service', a.id, { isActive: false })).isActive).toBe(false);
    const c = await loadCatalog();
    expect(c.services.find((s) => s.id === a.id)?.isActive).toBe(false);
    expect(() => assertActiveServices(['cut'], c)).not.toThrow();
    expect(() => assertActiveServices(['cut', a.code], c)).toThrow(/服務項目不在清單內/);
    expect((await updateCatalogItem('service', a.id, { isActive: true })).isActive).toBe(true);
  });

  it('排序：新項目排最後，可上移、下移，邊界不動', async () => {
    const b = await createCatalogItem('service', `${TAG} 接髮`);
    let ids = (await loadCatalog()).services.map((s) => s.id);
    expect(ids[ids.length - 1]).toBe(b.id);
    const before = [...ids];

    await updateCatalogItem('service', b.id, { move: 'up' });
    ids = (await loadCatalog()).services.map((s) => s.id);
    expect(ids.indexOf(b.id)).toBe(before.length - 2);

    await updateCatalogItem('service', b.id, { move: 'down' });
    expect((await loadCatalog()).services.map((s) => s.id)).toEqual(before);

    await updateCatalogItem('service', b.id, { move: 'down' });
    expect((await loadCatalog()).services.map((s) => s.id)).toEqual(before);
  });

  it('至少保留一位可選的設計師；找不到的項目回 404', async () => {
    const d = await createCatalogItem('designer', `${TAG} Amy`);
    const others = (await loadCatalog()).designers.filter((x) => x.isActive && x.id !== d.id);
    try {
      for (const x of others) await updateCatalogItem('designer', x.id, { isActive: false });
      await expect(updateCatalogItem('designer', d.id, { isActive: false })).rejects.toThrow(/至少要保留一位/);
    } finally {
      for (const x of others) await updateCatalogItem('designer', x.id, { isActive: true });
    }
    const c = await loadCatalog();
    expect(() => assertActiveDesigner(null, c)).not.toThrow();
    expect(() => assertActiveDesigner('gavin', c)).not.toThrow();
    expect(() => assertActiveDesigner('nobody', c)).toThrow(/設計師不在清單內/);
    await expect(updateCatalogItem('designer', 999999, { label: 'x' })).rejects.toThrow(/找不到/);
  });
});
