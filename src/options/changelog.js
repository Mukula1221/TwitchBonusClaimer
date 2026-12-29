'use strict';
// 每一版改了什麼。設定頁的「版本紀錄」照這個陣列畫出來，新版本加在最前面。
// 每一版：version（要和 manifest.json 一致）、date、items（改了什麼）、notes（要注意的事，沒有就整個省略）。
// items、notes 照語言分開寫：{ zh_TW: [...], en: [...], ja: [...] }，三種語言的條數要一樣、順序要對應。
// 只寫這三種，介面是其他語言時顯示英文的（i18n.js 的 pickLocale）。
// 翻譯直接寫在這裡、不用 t()：tools/ 產生 CHANGELOG.md 和 GitHub Release 說明時也會讀這個檔，那裡沒有 chrome.i18n。
(() => {
  const TBC = (globalThis.TBC ??= {});
  TBC.changelog = [
    {
      version: '1.2.1',
      date: '2026-12-29',
      items: {
        zh_TW: [
          '領取失敗不再算進次數。兩個分頁同時領到時，兩次都會記。',
          '在 Twitch 的「瀏覽」「設定」這類頁面，彈出視窗不再當成實況台。管理員在「跳出聊天視窗」領到的寶箱會記到正確的實況台，網址大小寫不同的同一台會併在一起。',
          '認得 Twitch 全部 30 種介面語言的寶箱按鈕。',
          '「重設統計」連點兩下不會再直接清掉統計。',
          '彈出視窗列出所有領過的實況台，「重設統計」和「設定」固定在最下面。停留超過一小時改用小時顯示。',
          '更新步驟寫的按鈕名稱，跟 Chrome、Edge、Firefox 現在的一樣。在 Edge 按「打開擴充功能管理頁」，會到有「載入解壓縮」的那一頁。',
          '檢查新版時連不上 GitHub，過 30 分鐘會再問一次。找不到發布的版本時，不再說已經是最新版。',
          '調整顏色，淺色和深色模式的字都更清楚。',
        ],
        en: [
          'Failed claims no longer count. When two tabs claim at the same moment, both are counted.',
          'The popup no longer shows Twitch pages like Browse and Settings as a channel. Claims from a moderator’s “Popout Chat” go to the right channel, and the same channel with different letter case is counted as one.',
          'Recognizes the chest button in all 30 languages Twitch offers.',
          'Double-clicking “Reset stats” no longer erases your stats right away.',
          'The popup lists every channel you’ve claimed on and keeps “Reset stats” and “Settings” at the bottom. Stays over an hour are shown in hours.',
          'The update steps use the button names Chrome, Edge, and Firefox show today. In Edge, “Open extensions page” opens the page that has “Load unpacked”.',
          'If an update check can’t reach GitHub, it tries again after 30 minutes. If no published version is found, it no longer says you’re up to date.',
          'Adjusted colors so text is easier to read in light and dark mode.',
        ],
        ja: [
          '受け取りに失敗したときは、回数に数えなくなりました。2 つのタブで同時に受け取ったときは、両方数えます。',
          'Twitch の「コンテンツを探す」や「設定」などのページを、チャンネルとして表示しなくなりました。モデレーターが「チャットをポップアウト」で受け取った分は正しいチャンネルに数え、大文字と小文字だけが違う同じチャンネルは 1 つにまとめます。',
          'Twitch の 30 言語すべてで、宝箱のボタンを見分けられます。',
          '「統計をリセット」をダブルクリックしても、すぐには消えなくなりました。',
          'ポップアップに、受け取ったことのあるチャンネルをすべて表示します。「統計をリセット」と「設定」はいつも下に表示します。1 時間を超える滞在は時間で表示します。',
          '更新手順のボタン名を、今の Chrome、Edge、Firefox の表示に合わせました。Edge で「拡張機能ページを開く」を押すと、「展開して読み込み」のあるページが開きます。',
          'アップデートの確認で GitHub につながらないときは、30 分後にもう一度確認します。公開されたバージョンが見つからないときに、最新版と表示しなくなりました。',
          '文字が読みやすいように、ライトモードとダークモードの色を調整しました。',
        ],
      },
      notes: {
        zh_TW: ['舊版另外存了最近 30 筆領取紀錄，沒有畫面在用，更新後會自動刪掉。領取次數不受影響。'],
        en: ['Earlier versions also kept your last 30 claims, which no screen used. They’re deleted after you update. Your claim counts stay the same.'],
        ja: ['以前のバージョンは直近 30 件の受け取り記録も保存していましたが、どの画面でも使っていないため、更新後に削除します。受け取り回数はそのままです。'],
      },
    },
    {
      version: '1.2.0',
      date: '2026-12-11',
      items: {
        zh_TW: [
          '支援 Firefox（140 以上）。',
          '介面支援 17 種語言：繁體中文、台語、簡體中文、英文、日文、韓文、德文、法文、西班牙文、巴西葡萄牙文、義大利文、俄文、波蘭文、土耳其文、泰文、越南文、印尼文。預設跟著瀏覽器，也可以在設定頁指定。',
          '新增設定頁：選語言、檢查新版、看版本紀錄。從彈出視窗最下面的「設定」打開。',
          '從 GitHub Releases 下載的版本每天自動檢查新版，有新版時彈出視窗上方會提示。換資料夾載入新版，領取統計會留著。',
        ],
        en: [
          'Firefox support (version 140 or later).',
          'The interface is available in 17 languages: Traditional Chinese, Taiwanese, Simplified Chinese, English, Japanese, Korean, German, French, Spanish, Brazilian Portuguese, Italian, Russian, Polish, Turkish, Thai, Vietnamese, and Indonesian. It follows your browser by default, and you can pick one in Settings.',
          'New Settings page for language, updates, and release notes. Open it from “Settings” at the bottom of the popup.',
          'Versions downloaded from GitHub Releases check for updates every day, and the popup tells you when one is available. Your stats stay when you load a new version from another folder.',
        ],
        ja: [
          'Firefox に対応しました（バージョン 140 以降）。',
          '画面が 17 言語に対応しました：繁体字中国語、台湾語、簡体字中国語、英語、日本語、韓国語、ドイツ語、フランス語、スペイン語、ブラジルポルトガル語、イタリア語、ロシア語、ポーランド語、トルコ語、タイ語、ベトナム語、インドネシア語。通常はブラウザーの言語に合わせ、設定ページで指定もできます。',
          '設定ページを追加しました。言語、アップデートの確認、更新履歴を見られます。ポップアップ下の「設定」から開きます。',
          'GitHub Releases からダウンロードした版は毎日アップデートを確認し、新しい版があるとポップアップでお知らせします。別のフォルダーから新しい版を読み込んでも統計は残ります。',
        ],
      },
      notes: {
        zh_TW: ['原本直接載入原始碼資料夾的版本，換成 GitHub Releases 的版本時算是另一個擴充功能，原本的領取統計不會帶過來。'],
        en: ['If you loaded the source folder before, the GitHub Releases version counts as a different extension, so your old stats don’t carry over.'],
        ja: ['これまでソースフォルダーを直接読み込んでいた場合、GitHub Releases の版は別の拡張機能として扱われるため、以前の統計は引き継がれません。'],
      },
    },
  ];
})();
