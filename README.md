# Twitch 寶箱自動領取

在 Twitch 實況台待一段時間後，聊天室下方會出現寶箱形狀的「額外獎勵」按鈕，點了可以拿 50 點頻道點數。這個擴充功能會自動偵測寶箱並幫你點下去。支援 Edge、Chrome 和 Firefox。

[English](docs/README.en.md) · [日本語](docs/README.ja.md)

## 功能

- 寶箱一出現就自動點擊（會隨機等 0.8～2.5 秒再點，比較像真人）
- Twitch 真的給了才算領到，領取失敗或點了沒反應會先休息 30 秒再試，不會一直狂點
- 從左側欄切換實況台也會繼續運作，只認畫面上看得到的寶箱，不會被上一台殘留的元素卡住
- 工具列彈出視窗可以暫停或開啟，並顯示領取次數、約得點數、各實況台的領取次數
- 彈出視窗的「目前分頁」會顯示正在看哪一台、待了多久、有沒有找到點數區塊和寶箱，方便判斷為什麼沒領到
- 介面支援 17 種語言，預設跟著瀏覽器，也可以在設定頁指定
- 從 GitHub Releases 下載的版本每天檢查一次有沒有新版，有新版時彈出視窗會提示
- 統計只存在這台電腦的瀏覽器裡（`chrome.storage.local`），不會傳到任何地方

## 安裝

從 [Releases](https://github.com/Mukula1221/TwitchBonusClaimer/releases/latest) 下載最新版。Release 頁面上 GitHub 自己加的「Source code (zip)」是原始碼，不是要下載的檔案。

### Edge、Chrome

1. 下載 `twitch-bonus-claimer-<版本>.zip`，解壓縮到一個之後不會刪掉的資料夾。
2. 開啟擴充功能頁面：Chrome 輸入 `chrome://extensions`，Edge 輸入 `edge://extensions`。
3. 打開右上角（Edge 在左下角）的「開發人員模式」。
4. 按「載入解壓縮」（Chrome 叫「載入未封裝項目」），選剛才解壓縮的資料夾，也就是有 `manifest.json` 的那一層。
5. 建議把擴充功能釘選到工具列，方便查看統計。

有新版時，彈出視窗上方會提示。下載新版、解壓縮到新的資料夾，照一樣的步驟載入就好，領取統計會留著。不要先按「移除」，移除會把統計一起刪掉。

### Firefox

Firefox 版還沒上架 Firefox 附加元件網站，目前只能暫時載入，關掉 Firefox 就會移除：

1. 下載 `twitch-bonus-claimer-<版本>-firefox.zip`，不用解壓縮。
2. 網址列輸入 `about:debugging#/runtime/this-firefox`。
3. 按「載入暫用附加元件」，選那個 zip。

Firefox 版不在私密視窗執行。

### 直接載入原始碼

想改程式的話，見 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 使用

1. 登入 Twitch
2. 打開任何實況台，正常觀看就好（分頁可以放在背景）
3. 寶箱出現時會自動領取，點工具列圖示可以看統計
4. 彈出視窗最下面的「設定」可以換語言、檢查新版、看版本紀錄

## 沒領到寶箱？先看「目前分頁」

在 Twitch 分頁上點工具列圖示，看「目前分頁」那一塊：

| 顯示 | 原因與處理 |
| --- | --- |
| 這個分頁沒有在執行 | 分頁是在安裝或更新擴充功能之前就開著的，重新整理 Twitch 分頁即可 |
| 點數區塊：找不到 | 沒登入，或聊天室被收起來了。寶箱長在聊天室輸入框下方，聊天室收起來就點不到 |
| 寶箱：還沒出現 | 正常。寶箱是依照在**同一個**實況台的觀看時間累積，大約每 15 分鐘一次；剛換台時要在新的實況台待一陣子才會出現 |
| 寶箱：點了沒反應 | Twitch 沒有反應或領取失敗，30 秒後會再試；一直這樣的話可能是 Twitch 改版，見下方「Twitch 改版可能失效」 |

如果畫面上明明看得到寶箱，「寶箱」卻顯示「還沒出現」，代表偵測方式跟不上 Twitch 的新版面，請照下方的說明調整選擇器。

## 注意事項

- **一定要登入**，沒登入的話 Twitch 不會出現寶箱。
- **分頁要開著**。放在背景沒問題，但 Chrome 會讓背景分頁的計時器變慢，最多可能晚一分鐘左右才領到。如果開了 Chrome 的「記憶體節省模式」，長時間沒播放的分頁可能被休眠，可以把 `twitch.tv` 加入「一律保持這些網站處於活動狀態」。
- **點數是估算值**：以每次 50 點計算，有訂閱加成時實際會更多。
- **Twitch 改版可能失效**：程式靠 `.claimable-bonus__icon` 這個 class 找寶箱、分辨有沒有領到，備用方式是比對點數區塊內按鈕的 `aria-label`（各種語言的「Claim Bonus」，例如「領取」）。如果哪天突然不會領了，用開發者工具檢查寶箱按鈕，再修改 `src/content/content.js` 最上面的 `BONUS_ICON_SELECTOR`、`SUMMARY_SELECTOR`、`BONUS_LABELS`。
- 在 Twitch 分頁按 F12 打開主控台，把層級設成「詳細」（Verbose），可以看到 `[Twitch 寶箱自動領取]` 開頭的紀錄。
- **檢查新版會連到 GitHub**：只送一個不帶 cookie 的查詢到 `api.github.com`，問最新的版本號，不會送出統計或設定。可以在設定頁關掉「每天自動檢查」。從商店安裝的版本完全不連 GitHub。
- 自動化工具可能不符合 Twitch 的服務條款，請自行斟酌使用。

## 檔案

| 檔案 | 用途 |
| --- | --- |
| `manifest.json` | 擴充功能設定（Manifest V3，只要 `storage`、`alarms` 權限，只在 twitch.tv 上執行） |
| `src/content/content.js` | 在 Twitch 頁面上偵測並點擊寶箱 |
| `src/popup/` | 工具列彈出視窗 |
| `src/options/` | 設定頁：語言、檢查新版、版本紀錄 |
| `src/background/` | 背景程式：每天叫一次檢查新版、記領取統計 |
| `src/shared/` | 介面文字、檢查新版、共用樣式 |
| `_locales/` | 17 種語言的介面文字 |
| `icons/` | 圖示，用 `node tools/make-icons.js` 產生 |
| `tools/` | 檢查、打包、產生版本紀錄的腳本 |
| `test/` | 開發用的測試頁和單元測試，正式使用不需要 |
| [`CHANGELOG.md`](CHANGELOG.md) | 每一版改了什麼 |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | 開發、打包、發版的步驟 |

## 測試

不用真的等寶箱出現，用模擬的 Twitch 點數區塊驗證偵測與點擊邏輯：

```bash
node test/server.js
```

然後在瀏覽器開 <http://127.0.0.1:8766/teststreamer>，約 50 秒後會顯示每一項 PASS / FAIL（包含模擬從左側欄換台）。

彈出視窗和設定頁的版面可以開 <http://127.0.0.1:8766/test/preview.html> 用假資料預覽。網址參數：

| 參數 | 看什麼 |
| --- | --- |
| `?page=options` | 設定頁，沒給是彈出視窗 |
| `?lang=en` | 介面語言，值是 `_locales/` 底下的資料夾名稱，沒給是繁體中文 |
| `?tab=none` | 彈出視窗的「這個分頁沒有在執行」 |
| `?update=1` | 假裝 GitHub 上有新版 |

參數可以一起用，例如 `?page=options&lang=ja&update=1`。

檢查和單元測試：

```bash
node tools/check.js
```

```bash
node --test test/unit/*.test.js
```
