'use strict';
// 背景程式：每天叫一次檢查新版，記領取統計（stats.js）。寶箱的偵測和點擊都在 src/content/content.js。
// Edge、Chrome 用 service worker，靠下面的 importScripts 載入其他檔。
// Firefox 版改列在 manifest 的 background.scripts，順序由 tools/build.js 照這裡的 importScripts 產生，所以 importScripts 一行一個檔。
if (typeof importScripts === 'function') {
  importScripts('../shared/update.js');
  importScripts('stats.js');
}

(() => {
  const UPDATE_ALARM = 'update-check';
  const RETRY_ALARM = 'update-retry';

  // 沒問到就排時間再問一次。電腦剛喚醒時計時器馬上會響，網路常常還沒接上，每次都等一天的話可能一直問不到
  async function checkForUpdate() {
    try {
      if (await TBC.update.updateTick()) await chrome.alarms.create(RETRY_ALARM, { delayInMinutes: TBC.update.RETRY_MINUTES });
    } catch (err) {
      console.warn('[Twitch 寶箱自動領取] 檢查新版失敗', err); // i18n-ignore：給開發者看的
    }
  }

  // 背景程式一直沒被叫醒時，靠這個計時器每 6 小時叫一次
  chrome.alarms.get(UPDATE_ALARM).then((alarm) => {
    if (!alarm) chrome.alarms.create(UPDATE_ALARM, { periodInMinutes: 360 });
  });

  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === UPDATE_ALARM || alarm.name === RETRY_ALARM) checkForUpdate();
  });

  checkForUpdate();
})();
