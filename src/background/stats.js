'use strict';
// 記領取統計。Twitch 分頁領到寶箱時通知這裡，由背景程式一次寫一筆。
// 統計要讀出來、加一、再寫回去，讓各個分頁自己寫的話，同時領到時後寫的會蓋掉先寫的。
(() => {
  // 1.2.0 和更早的版本還存了最近 30 筆領取紀錄，沒有畫面在用，清掉
  chrome.storage.local.remove('history');

  // 1.2.0 和更早的版本照網址原樣記，/Shroud 和 /shroud 會分成兩台，這裡併回同一台
  function mergeCase(channels) {
    const merged = {};
    for (const [name, count] of Object.entries(channels)) {
      const key = name.toLowerCase();
      merged[key] = (merged[key] || 0) + count;
    }
    return merged;
  }

  async function save({ channel, at }) {
    const { stats = {} } = await chrome.storage.local.get('stats');
    const channels = mergeCase(stats.channels || {});
    if (channel) channels[channel] = (channels[channel] || 0) + 1;
    await chrome.storage.local.set({
      stats: {
        total: (stats.total || 0) + 1,
        lastClaimAt: at,
        lastChannel: channel,
        since: stats.since || at,
        channels,
      },
    });
  }

  // 前一筆寫完才寫下一筆。這一筆沒寫成功只影響它自己，後面的照樣寫
  let queue = Promise.resolve();

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || msg.type !== 'claim') return false;
    queue = queue
      .then(() => save(msg))
      .catch((err) => console.warn('[Twitch 寶箱自動領取] 統計沒有存成功', err)) // i18n-ignore：給開發者看的
      .then(() => sendResponse(true));
    // 寫完才回覆，瀏覽器才不會在寫到一半時停掉背景程式
    return true;
  });
})();
