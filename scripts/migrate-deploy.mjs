/**
 * 建置時套用 migration（npm run build 會呼叫）。
 *
 * Vercel 的 Preview 與 Production 目前共用同一個資料庫，若預覽建置也跑 migration，
 * 尚未審查、合併的分支就會先改到正式資料庫。所以：
 *   - VERCEL_ENV=preview：略過（除非設了 MIGRATE_ON_PREVIEW=1，供日後 Preview 有獨立資料庫時使用）
 *   - 其他情況（Production、本機、CI）：照常執行 prisma migrate deploy
 *
 * 帶新 migration 的 PR，預覽會以新程式碼對到舊的資料表結構，部分功能可能出錯；合併後正式建置才會套用。
 */
import { spawnSync } from 'node:child_process';

const env = process.env.VERCEL_ENV;
const previewAllowed = process.env.MIGRATE_ON_PREVIEW === '1';

if (env === 'preview' && !previewAllowed) {
  console.log(
    '[migrate-deploy] VERCEL_ENV=preview：略過 prisma migrate deploy（Preview 與正式環境共用資料庫；要啟用請設 MIGRATE_ON_PREVIEW=1）',
  );
  process.exit(0);
}

console.log(`[migrate-deploy] 執行 prisma migrate deploy（VERCEL_ENV=${env ?? '未設定'}）`);
const result = spawnSync('npx', ['prisma', 'migrate', 'deploy'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
if (result.error) {
  console.error(result.error);
  process.exit(1);
}
process.exit(result.status ?? 1);
