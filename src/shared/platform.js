'use strict';
// 各瀏覽器不一樣的地方集中在這裡，其他檔不要自己看 userAgent 或寫死 chrome-extension://。
// tools/check.js 會擋。這個檔不用別的檔，要最先載入。
(() => {
  const TBC = (globalThis.TBC ??= {});
  if (TBC.platform) return;

  // 擴充功能自己的網址開頭，例如 chrome-extension://<ID>。Firefox 是 moz-extension://。
  // 不用 URL 的 origin：這種網址開頭照網址規格 origin 會是 "null"。
  // 測試頁的假 API 回傳相對路徑，所以要給基準網址。
  function extensionOrigin() {
    return new URL(chrome.runtime.getURL(''), self.location.href).href.replace(/\/$/, '');
  }

  // 瀏覽器核心：firefox，或 chromium（Edge、Chrome、Opera 這些）。看擴充功能網址的開頭，不看 userAgent。
  function engine() {
    return extensionOrigin().startsWith('moz-extension:') ? 'firefox' : 'chromium';
  }

  // 目前這一頁是不是擴充功能自己的畫面（彈出視窗、設定頁），畫面都放在 src/ 底下。
  // Firefox 的背景程式是瀏覽器產生的 /_generated_background_page.html，有 document 但不是畫面。
  // 測試頁是 http 開頭，假 API 算出來的網址也在同一個網站底下，所以先排除 http、https。
  function isExtensionPage() {
    if (typeof document === 'undefined' || /^https?:$/.test(location.protocol)) return false;
    return location.href.startsWith(extensionOrigin() + '/src/');
  }

  // 擴充功能能不能用 tabs.create 開瀏覽器的擴充功能管理頁。
  // Firefox 的 about:debugging、about:addons 會被拒絕（Illegal URL），只能請使用者自己打網址。
  function canOpenExtensionsPage() {
    return engine() === 'chromium';
  }

  TBC.platform = { extensionOrigin, engine, isExtensionPage, canOpenExtensionsPage };
})();
