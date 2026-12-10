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
