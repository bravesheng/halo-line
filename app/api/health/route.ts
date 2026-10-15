import { databaseHost, prisma } from '@/lib/db';
import { APP_VERSION, BUILD_TIME } from '@/lib/version';

/** 部署後的健康檢查：資料庫是否連得上、migration 是否已套用；不回傳任何密鑰 */
export async function GET() {
  const started = Date.now();
  try {
    const rows = await prisma.$queryRaw<Array<{ count: bigint }>>`SELECT count(*)::bigint AS count FROM _prisma_migrations WHERE finished_at IS NOT NULL`;
    return Response.json({
      ok: true,
      version: { commit: APP_VERSION, builtAt: BUILD_TIME },
      db: { host: databaseHost(), migrationsApplied: Number(rows[0]?.count ?? 0), latencyMs: Date.now() - started },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return Response.json({ ok: false, db: { host: databaseHost(), error: message.slice(0, 300) } }, { status: 503 });
  }
}
