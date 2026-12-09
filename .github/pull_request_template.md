## 改了什麼

<!-- 用一兩句話說明這次的改動，以及顧客／店家會看到什麼不同 -->

## 為什麼

<!-- 相關 Issue 或背景，例如：Closes #12 -->

## 怎麼測的

<!-- 例如：新增 lib/booking/xxx.test.ts；在開發用 LINE 帳號實際送出預約。畫面有改請附截圖（遮掉個資） -->

## 檢查清單

- [ ] 本機 `npm run lint && npm run typecheck && npm test` 通過
- [ ] 沒有 commit 任何金鑰、`.env.local` 或真實顧客資料
- [ ] 有改 `prisma/schema.prisma`：已附上 migration、沒有修改已合併的舊 migration，並已在本機驗證（沒有預覽部署，合併後正式建置才會套用）
- [ ] 有新增環境變數：已更新 `.env.example`、`lib/env.ts`、README「環境變數」表，並在下方列出要請擁有者在 Vercel 補的變數
- [ ] 有改 Rich Menu（`scripts/richmenu/`）：合併後需要重跑部署指令

## 部署注意事項

<!-- 合併後需要人工處理的事，例如：Vercel 要新增的環境變數名稱（不要貼值）、要重跑 Rich Menu、要通知店家。沒有就寫「無」 -->
