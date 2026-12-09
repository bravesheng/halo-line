# 協作指南

本機環境的建立方式見 [README](README.md#本機開發)。這份文件說明怎麼送出改動，以及金鑰與個資的規範。

## 工作流程

1. 從最新的 `main` 開分支：`git switch main && git pull && git switch -c feat/簡短說明`
   - 前綴建議：`feat/`（新功能）、`fix/`（修錯）、`docs/`（文件）、`chore/`（設定、相依套件）。
2. 改完在本機跑一次：

   ```bash
   npm run lint && npm run typecheck && npm test
   ```

3. 推上 GitHub 開 Pull Request，依範本填寫。CI（`.github/workflows/ci.yml`）會跑 lint、型別檢查、測試與金鑰掃描。
4. **CI 全部通過就可以自己合併**：按「Merge pull request」（只開放 merge commit），或開 PR 後直接按「Enable auto-merge」，CI 一通過就會自動合併。合併後分支會自動刪除，`main` 約 1～2 分鐘內部署到正式環境並套用 migration；合併後請看一下 `https://halo-line.vercel.app/api/health` 的 `version.commit` 是否已更新。
5. `main` 有分支保護：不能直接推、不能強制推送或刪除，只能透過 PR 且 CI 通過才能合併。
6. 帶 migration、改 LINE 卡片或預約流程這類影響較大的改動，建議合併前先請擁有者（`@bravesheng`）看過；PR 會自動請擁有者審查，但不是合併的必要條件。
7. 預覽部署已停用，PR 上不會有 Vercel 預覽網址，請以 CI 與本機測試為準（原因見 README「部署」）。

### Commit 訊息

用中文寫「這次改了什麼、對使用者有什麼影響」，例如：

```
設計師改為必選，移除內建的「不指定」選項
```

一個 commit 做一件事；畫面有改的話在 PR 附截圖（記得遮掉個資，見下方）。

## 資料庫 migration

- 改 `prisma/schema.prisma` 後執行 `npm run db:migrate -- --name 說明`，產生的 `prisma/migrations/<時間>_<名稱>/` 要一起 commit。
- migration 只在合併進 `main` 後的正式建置才會套用（預覽部署已停用；日後重新開啟時，`scripts/migrate-deploy.mjs` 也會讓預覽建置略過 migration）。帶 migration 的 PR 請在本機驗證。
- **已經合併進 `main` 的 migration 不可再修改或刪除**，正式資料庫已經套用過。要改就再加一個新的 migration。
- 刪欄位、改型別、改名這類破壞性改動要分兩次部署：先讓程式不再用舊欄位，下一次再移除。
- 兩個人同時加 migration 時，後合併的人先 rebase 到最新 `main`，確認時間戳順序正確、本機 `npm run db:migrate` 能從頭跑完。

## 金鑰與機密

這個 repo 是**公開的**，任何人都看得到程式碼、Issue、PR 與 commit 訊息。repo 不放任何真正的金鑰，協作者也不需要正式環境的金鑰。

- 機密只放在兩個地方：本機的 `.env.local`（已被 `.gitignore` 排除）與 Vercel 的環境變數（擁有者維護）。
- `.env.example` 只放變數名稱與說明，不填真實值。
- 開發時用自己的「開發用」LINE channel（見 README），不要拿正式帳號的 token 測試。
- 不要把金鑰貼進 Issue、PR、commit 訊息、截圖或聊天群組；需要交接時用密碼管理工具分享。
- `NEXT_PUBLIC_` 開頭的變數會被打包到瀏覽器，不可放機密。
- 新增環境變數：同時改 `.env.example`、`lib/env.ts` 的 schema 與 README 的「環境變數」表，並在 PR 說明請擁有者到 Vercel 補上 Production／Preview 的值。

### 不小心 commit 了金鑰

刪掉檔案或改寫歷史都不夠，push 出去的內容要當作已經外流：

1. 立刻通知擁有者。
2. 到對應的後台重新產生（作廢舊的），再更新 `.env.local` 與 Vercel：
   - `LINE_CHANNEL_SECRET`：LINE Developers Console → Messaging API channel → Basic settings → Channel secret → Issue
   - `LINE_CHANNEL_ACCESS_TOKEN`：同 channel → Messaging API → Channel access token → Reissue
   - 資料庫連線字串：Prisma Postgres／Neon 後台重設密碼
   - `CRON_SECRET`、`SESSION_SECRET`：換一組新的隨機字串（換 `SESSION_SECRET` 會讓所有後台人員重新登入）
   - `WEB_PUSH_PRIVATE_KEY`：重新產生 VAPID 金鑰，所有裝置要重新開啟通知
3. 再處理 git 歷史。

## 個資

系統會存顧客的姓名、電話與 LINE userId。

- 測試資料用假名、假電話（例如 `0900-000-000`）。
- Issue、PR、截圖不要出現真實顧客的姓名、電話或 userId（repo 是公開的）。
- 程式不要把電話號碼寫進 log（見 [docs/plan.md](docs/plan.md) 第 13 節）。

## 回報安全性問題

發現漏洞或金鑰外流時，**不要開公開的 Issue**，直接私下聯絡擁有者。

## 程式慣例

- TypeScript、ESLint 依專案設定；UI 文字一律繁體中文。
- 店家資訊、時段、公休等設定集中在 `config/salon.ts`；服務項目與設計師存資料庫，由後台「設定」頁維護。
- 純邏輯放 `lib/`，並在旁邊加 `*.test.ts`（Vitest）。
- 這版 Next.js 有不相容改動，寫程式前先看 `node_modules/next/dist/docs/`（見 [AGENTS.md](AGENTS.md)）。
