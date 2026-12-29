# 參與開發

## 開發環境

- Edge 或 Chrome，版本 108 以上。
- 要測 Firefox 版的話，Firefox 140 以上。
- Node.js 22.2 以上。只用來跑檢查、測試和打包，不用 `npm install`，也沒有要裝的套件。

## 載入開發中的版本

1. 打開擴充功能管理頁（`edge://extensions` 或 `chrome://extensions`），打開「開發人員模式」。
2. 按「載入解壓縮」（Chrome 叫「載入未封裝項目」），選這個專案的資料夾，也就是有 `manifest.json` 的那一層。
3. 改了 `src/background/` 或 `src/content/` 之後，在擴充功能管理頁按「重新載入」，開著的 Twitch 分頁也要重新整理。只改彈出視窗或設定頁的話，重新打開那一頁就好。

直接載入專案資料夾的是開發版。開發版的擴充功能 ID 跟資料夾位置綁在一起，跟從 Releases 下載的 GitHub 版是兩個不同的擴充功能，統計不互通。同一個瀏覽器不要同時開著開發版和 GitHub 版，不然兩個都會去點寶箱。

Firefox 不能直接載入專案資料夾，因為專案的 `manifest.json` 是 Edge、Chrome 的寫法。要先打包 Firefox 版：

1. 執行 `node tools/build.js firefox`，檔案在 `dist/store/twitch-bonus-claimer-<版本>-firefox.zip`。
2. Firefox 網址列輸入 `about:debugging#/runtime/this-firefox`，按「載入暫用附加元件」，選那個 zip，不用解壓縮。
3. 改了程式要重新打包，再按那個附加元件的「重新載入」。關掉 Firefox 後暫時附加元件就會移除，下次要再載入一次。

## 專案結構

```text
manifest.json                 擴充功能的設定檔，版本號以這裡為準
_locales/<語言>/messages.json  介面文字，17 種語言
icons/                        圖示，用 node tools/make-icons.js 產生
src/
  background/background.js    背景程式，每天叫一次檢查新版
    stats.js                  記領取統計，Twitch 分頁領到時通知它
  content/content.js          在 Twitch 頁面上找寶箱、點下去
  popup/                      工具列彈出視窗
  options/                    設定頁：語言、檢查新版、版本紀錄
    changelog.js              每一版改了什麼
  shared/
    platform.js               判斷是哪個瀏覽器
    i18n.js                   介面文字
    update.js                 到 GitHub 檢查新版
    base.css                  彈出視窗和設定頁共用的顏色、字型、按鈕
platforms/firefox/manifest.json  Firefox 版要蓋上去的 manifest 欄位
tools/                        檢查、打包、產生版本紀錄的腳本
test/                         手動測試頁、單元測試
.github/workflows/            GitHub Actions
```

| 檔案 | 用途 |
| --- | --- |
| `tools/check.js` | 推上去前的檢查：版本號、版本紀錄、翻譯、打包清單、程式語法。CI 每次都會跑。 |
| `tools/build.js` | 打包三種 zip，見「各瀏覽器的版本」。 |
| `tools/changelog.js` | 從 `src/options/changelog.js` 產生 `CHANGELOG.md`。 |
| `tools/release-notes.js` | 產生 GitHub Release 的說明，發版時 GitHub Actions 會用。 |
| `tools/files.js` | 正式版 zip 要放哪些檔案。 |
| `.github/workflows/ci.yml` | 推上任何分支或開 PR 時，跑檢查、單元測試和打包。 |
| `.github/workflows/release.yml` | 推 `v` 開頭的標籤時，檢查過了就建立 Release。 |

## 各瀏覽器的版本

同一個版本打包成三種 zip，裡面的檔案一樣，只有 `manifest.json` 不同，由 `tools/build.js` 的 `TARGETS` 產生：

| 版本 | 檔名 | 給誰用 | manifest 的差別 |
| --- | --- | --- | --- |
| GitHub 版 | `twitch-bonus-claimer-<版本>.zip` | Edge、Chrome 載入解壓縮 | 加了固定擴充功能 ID 的公鑰 `key` |
| Chromium 商店版 | `twitch-bonus-claimer-<版本>-chromium-store.zip` | 上傳 Chrome Web Store、Edge Add-ons | 跟專案的一樣 |
| Firefox 版 | `twitch-bonus-claimer-<版本>-firefox.zip` | 上傳 AMO，或 Firefox 暫時載入 | 蓋上 `platforms/firefox/manifest.json`，背景程式改列在 `background.scripts` |

Firefox 版的設定：

- `gecko.id` 是固定的 ID，上架 AMO 之後不能換。`src/shared/update.js` 的 `FIREFOX_ID` 要跟它一樣，單元測試會比對。
- `strict_min_version` 是 `140.0`：Firefox 140 起才認得 `data_collection_permissions`。
- `data_collection_permissions.required` 是 `["none"]`：擴充功能不蒐集任何資料。
- `incognito` 是 `not_allowed`：AMO 規定不能存私密視窗的資料，領取統計會存，所以 Firefox 版不在私密視窗執行。

`tools/check.js` 會擋：各版本要的權限不一樣、商店版有 `key`、專案的 `manifest.json` 有 `key`、Firefox 版少了上面的欄位。

### 檢查新版

`src/shared/update.js` 用 `chrome.management.getSelf()` 的安裝方式和擴充功能 ID 分出四種：

| 安裝方式 | 怎麼認 | 檢查新版 |
| --- | --- | --- |
| GitHub 版 | 載入解壓縮，ID 是 `cgbpjlcckngaleddhcfhiohbhlbmpfdk` | 每天自動問，可以在設定頁關掉 |
| Firefox 暫時載入 | ID 是 Firefox 版的 `gecko.id` | 按「立即檢查」才問 |
| 開發版 | 載入解壓縮，ID 是其他的 | 按「立即檢查」才問 |
| 商店版 | 不是載入解壓縮 | 不連 GitHub，商店自己更新 |

每天自動問的時候沒問到（連不上、GitHub 出錯），過 30 分鐘會再問一次，間隔是 `src/shared/update.js` 的 `RETRY_MINUTES`。

GitHub 版的 ID 來自 `tools/build.js` 的 `RELEASE_KEY`。改掉這把公鑰，已經裝過 GitHub 版的人會變成另一個擴充功能、看不到原本的統計。

## 介面文字和多國語系

- 介面文字都在 `_locales/<語言>/messages.json`，HTML 用 `data-i18n`、`data-i18n-title`、`data-i18n-aria-label`，程式用 `t('key')`，有數量的用 `tn('key', 數量)`。
- 新增一個 key：每種語言都要加。有數量的 key 要有 `_one`、`_other`，還要照那個語言的文法補 `_few`、`_many`（`tools/check.js` 會說缺哪些）。
- 新增一種語言：
  1. 加 `_locales/<語言>/messages.json`，`locale_code` 是資料夾名稱，`lang_tag` 是 BCP 47 寫法。
  2. 加到 `src/shared/i18n.js` 的 `i18nLocales()`、`tools/lib/i18n-check.js` 的 `LOCALES`、`src/options/options.js` 的 `LANGUAGE_NAMES`。
- 安裝和更新的說明會寫到瀏覽器的按鈕，例如「載入解壓縮」。瀏覽器改名時，先改 `test/unit/browser-labels.test.js` 的表，再照沒過的測試改 `_locales/`、README 和 `tools/lib/project.js`。
- 版本紀錄（`src/options/changelog.js`）和 GitHub Release 說明只寫繁中、英文、日文，其他語言的介面顯示英文的版本紀錄。
- `content.js` 只有給開發者看的 console 訊息，那一行寫 `// i18n-ignore` 就不用翻。

## 檢查和測試

- `node tools/check.js`：檢查版本號、版本紀錄、翻譯、打包清單和程式語法。要打包的程式裡出現 `innerHTML`、`eval` 這類會把字串當成 HTML 或程式執行的寫法也會擋下來，畫面一律用 `textContent`、`createElement` 建。
- `node --test test/unit/*.test.js`：單元測試，包含領寶箱、記統計、彈出視窗、設定頁、檢查新版、顏色對比和打包。網頁和瀏覽器是假的（`test/unit/fake-dom.js`、`test/unit/fake-browser.js`），跑的是 `src/` 真的程式。
- `node test/server.js`：手動測試頁，見 README 的「測試」。
- 單元測試和手動測試頁用同一個假寶箱 `test/fake-chest.js`，行為照 Twitch 網站寫。Twitch 改版時先改它，再看哪些測試沒過。

## 版本號

照[語意化版本](https://semver.org/lang/zh-TW/)：

- 只修問題：加第三碼，例如 1.2.0 → 1.2.1。
- 加功能或改畫面：加第二碼，例如 1.2.0 → 1.3.0。
- 舊資料或舊設定不能直接沿用：加第一碼，例如 1.2.0 → 2.0.0。

## 發布新版

1. 改 `manifest.json` 的 `version`。
2. 在 `src/options/changelog.js` 最上面加這一版的說明，繁中、英文、日文都要寫。
3. 執行 `node tools/changelog.js` 更新 `CHANGELOG.md`。
4. 執行 `node tools/check.js`、`node --test test/unit/*.test.js`，再開手動測試頁確認寶箱測試全部通過。
5. commit，推上 GitHub，合併到 `main`。
6. 在 `main` 打標籤，推上 GitHub。標籤一定要 `v` 開頭，像 `1.3.0` 這種沒有 `v` 的標籤不會觸發發布：

   ```bash
   git tag v1.3.0
   ```

   ```bash
   git push origin main --tags
   ```

7. 推標籤之後，GitHub Actions 分兩段跑，前一段過了才跑下一段：
   1. 檢查：確認標籤跟 `manifest.json` 的版本一樣，再跑單元測試。
   2. 打包並建立標題是 `v1.3.0` 的 Release，附上三種 zip 和各自的 `.sha256`。Release 頁面上 GitHub 自己加的「Source code (zip)」是原始碼，不是要給人裝的檔案。

   檢查沒過時，刪掉標籤、修好、再推一次。刪標籤的指令（以 `v1.3.0` 為例）：

   ```bash
   git push origin :refs/tags/v1.3.0
   ```

   ```bash
   git tag -d v1.3.0
   ```

8. 要上架的話，從 Release 下載 `-chromium-store.zip` 和 `-firefox.zip`，到各商店的後台手動上傳。商店的上傳金鑰能直接把新版推給所有使用者，所以不放進 CI。

想在本機先看打包結果，執行 `node tools/build.js all`，檔案會在 `dist/`。同一版每次打包出來的 zip 都一模一樣。

推上分支或開 PR 時，CI 也會打包一份，放在那次執行頁面最下面的「Artifacts」。這份只給測試用，90 天後會被 GitHub 刪掉，正式版一律從 Releases 下載。
