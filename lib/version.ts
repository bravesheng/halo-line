/** 建置時由 next.config.ts 寫入：commit 前 7 碼與台北時間的建置時刻 */
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? 'dev';
export const BUILD_TIME = process.env.NEXT_PUBLIC_BUILD_TIME ?? '';

/** 例如「578a18b（10/15 09:40）」 */
export function versionText(): string {
  return BUILD_TIME ? `${APP_VERSION}（${BUILD_TIME}）` : APP_VERSION;
}
