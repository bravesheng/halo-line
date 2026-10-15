import { execSync } from 'node:child_process';
import type { NextConfig } from 'next';

/** 版本號：Vercel 建置時有 VERCEL_GIT_COMMIT_SHA；本機用 git 取得；都取前 7 碼 */
function commitSha(): string {
  const fromVercel = process.env.VERCEL_GIT_COMMIT_SHA;
  if (fromVercel) return fromVercel.slice(0, 7);
  try {
    return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'dev';
  }
}

/** 建置時間（台北），例如 10/15 09:40 */
function buildTime(): string {
  return new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // 建置時寫進程式碼，後台標題下方與 /api/health 會顯示，用來確認部署是否已更新
  env: {
    NEXT_PUBLIC_APP_VERSION: commitSha(),
    NEXT_PUBLIC_BUILD_TIME: buildTime(),
  },
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
