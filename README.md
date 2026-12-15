# 弘天團隊鑰匙管理系統

房仲鑰匙＋產調借還管理。借鑰匙的人掃 QR Code，填姓名、電話、店名即可借出（不用驗身分）；歸還先申請、店內人員確認；借出逾時 10 小時、委託即將到期，LINE 自動通知秘書與承辦人。

## 功能
- 物件：編號、地址、承辦人、委託期限、狀態（委託中／已延期／已過期／屋主不賣下架／已成交）
- 每物件專屬 QR，連到 `/borrow/物件編號`；可勾選同時借產調，也可只借產調
- 歸還申請＋店內確認（填確認人）；同電話再次借用自動帶出姓名店名
- 兩級 PIN：管理員（店長/秘書）可建檔、編輯、匯入、設定 LINE；店內人員可看狀態、確認歸還
- Excel/CSV 匯入物件（Excel 另存 CSV 後上傳，附範本下載與 `sample.csv`）
- QR 標籤列印頁 `/labels`（QR＋編號＋地址＋承辦人）
- 借還紀錄查詢、匯出 CSV
- LINE Messaging API 推播：借出／申請歸還／確認歸還／逾時 10 小時／委託到期，同時通知秘書與承辦人

## 本機啟動
```bash
cd hongtian-key-system
node server.js
# 開 http://localhost:3000，第一次開啟設定管理員與店內人員 PIN
```
零外部依賴，只需 Node.js 18 以上。資料存在同目錄 `data.json`（請定期備份這個檔）。

## 部署：Render（免費方案）
1. 把這個資料夾推到 GitHub（需要 GitHub 帳號）。
2. 到 render.com 註冊（可用 GitHub 登入）→ New → Web Service → 選這個 repo。
3. 設定：Runtime = Node，Build Command 留空，Start Command = `node server.js`。
4. 選 Free 方案 → Create Web Service，等部署完成拿到網址（例如 `https://hongtian-key.onrender.com`）。
5. 開網址設定 PIN，匯入物件，印 QR 標籤即可使用。

### 免費方案限制（重要）
- **閒置會休眠**：15 分鐘沒人用會睡著，下一個人掃 QR 要等約 30–60 秒喚醒。正式營運建議升級付費方案（約 US$7/月起）或改用 VPS。
- **資料不持久**：免費方案重啟/重新部署時 `data.json` 會被清空！物件與借還紀錄會不見。正式使用前務必升級付費方案並掛 Persistent Disk，或改用下方 VPS。
- 每月免費額度有限，單店使用通常足夠。

## 部署：Railway（替代）
1. railway.app 用 GitHub 登入 → New Project → Deploy from GitHub repo。
2. Start Command 設 `node server.js`；加 Volume 掛到專案目錄保存 `data.json`。
3. 產生公開網址（Settings → Networking → Generate Domain）。
- Railway 無長期免費方案（試用額度用完需付費，約 US$5/月起），但不休眠、Volume 可保存資料。

## 部署：VPS（最穩定，約 NT$150–300/月）
1. 租一台 VPS（中華電信、Linode、Vultr 等），系統選 Ubuntu。
2. 安裝 Node.js 18+，把資料夾上傳上去。
3. 用 pm2 常駐：`npm i -g pm2 && pm2 start server.js --name hongtian-key && pm2 save`
4. 前面加 Nginx 反向代理＋Let's Encrypt 免費 HTTPS，並綁自己的網域（例如 key.你們網域.tw）。

## LINE 通知設定
1. 到 LINE Official Account Manager（manager.line.biz）建立官方帳號。
2. 到 LINE Developers（developers.line.biz）建立 Messaging API Channel，取得 **Channel access token**（長效版）。
3. 秘書與承辦人先加官方帳號好友；推播對象 ID（userId/groupId）可從官方帳號後台或 webhook 取得。
4. 登入本系統 →「LINE 設定」填 token 與秘書 ID；每個物件編輯頁填承辦人 LINE ID。
5. 按「傳送測試通知」確認收到。

## 注意事項
- PIN 請勿用太簡單的數字；管理員 PIN 只給店長/秘書。
- `data.json` 含借用人姓名電話與 LINE token，請勿公開分享，定期備份。
- QR 標籤印好後若換網址，要重新列印（QR 連的是當下網址）。
