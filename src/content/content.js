'use strict';
// 在 Twitch 實況台自動偵測「額外獎勵」寶箱並點擊領取。
// Twitch 是單頁應用，換台不會重新載入頁面，所以用 MutationObserver 一直盯著畫面變化。
(() => {
  // 點數區塊：聊天室輸入框下方、顯示目前點數的那一塊，寶箱就出現在它旁邊。
  const SUMMARY_SELECTOR = '.community-points-summary, [data-test-selector="community-points-summary"]';
  // 寶箱圖示的 class，不受介面語言影響，是主要的判斷依據。
  const BONUS_ICON_SELECTOR = '.claimable-bonus__icon';
  // 備用判斷：按鈕的 aria-label 會隨介面語言改變，只在點數區塊內比對，避免誤點其他按鈕。
  const BONUS_LABELS = ['Claim Bonus', '領取', '领取']; // i18n-ignore：比對 Twitch 網頁上的按鈕文字

  const CLICK_DELAY_MIN = 800; // 看到寶箱後隨機等一下再點，比較像真人
  const CLICK_DELAY_MAX = 2500;
  const CONFIRM_TIMEOUT = 6000; // 點下去後等寶箱消失才算領到
  const RETRY_AFTER_FAIL = 30000; // 點了沒反應就先休息，免得一直狂點；換台會重新計算
  const BACKUP_INTERVAL = 10000; // 背景分頁的畫面更新可能變慢，定時再檢查一次
  const HISTORY_LIMIT = 30;

  let enabled = true;
  let busy = false; // 正在等待點擊或確認結果時，不重複觸發
  let retryAt = 0;
  let checkQueued = false;
  let observer = null;
  let backupTimer = null;
  let watching = ''; // 目前在看的實況台
  let watchingSince = Date.now();

  function log(...args) {
    console.debug('[Twitch 寶箱自動領取]', ...args); // i18n-ignore：給開發者看的
  }

  // 擴充功能被重新載入或移除後，舊的內容腳本還留在頁面上，這時呼叫 chrome.* 會丟錯。
  function contextAlive() {
    try {
      return Boolean(chrome.runtime && chrome.runtime.id);
    } catch {
      return false;
    }
  }

  // 只算畫面上看得到的元素：換台時 Twitch 可能還留著上一台藏起來的元素，點了也沒用。
  function isVisible(el) {
    if (!el.isConnected || !el.getClientRects().length) return false;
    return getComputedStyle(el).visibility !== 'hidden';
  }

  function findBonusButtons() {
    const found = new Set();
    for (const icon of document.querySelectorAll(BONUS_ICON_SELECTOR)) found.add(icon.closest('button') || icon);
    for (const summary of document.querySelectorAll(SUMMARY_SELECTOR)) {
      for (const btn of summary.querySelectorAll('button[aria-label]')) {
        const label = btn.getAttribute('aria-label');
        if (BONUS_LABELS.some((text) => label.includes(text))) found.add(btn);
      }
    }
    return [...found].filter((el) => isVisible(el) && !el.disabled);
  }

  // 網址第一段就是實況主帳號；彈出式聊天室是 /popout/<帳號>/chat。
  function currentChannel() {
    const parts = location.pathname.split('/').filter(Boolean);
    if (parts[0] === 'popout' || parts[0] === 'embed' || parts[0] === 'moderator') return parts[1] || '';
    return parts[0] || '';
  }

  // 換台後重新計算停留時間，也取消上一台留下的重試等待。
  function trackChannel() {
    const channel = currentChannel();
    if (channel === watching) return;
    log('切換實況台', watching || '（無）', '→', channel || '（無）'); // i18n-ignore：給開發者看的
    watching = channel;
    watchingSince = Date.now();
    retryAt = 0;
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  // 點下去的那顆按鈕消失或被藏起來，才算領到。
  async function waitUntilGone(btn) {
    const deadline = Date.now() + CONFIRM_TIMEOUT;
    do {
      await sleep(300);
      if (!findBonusButtons().includes(btn)) return true;
    } while (Date.now() < deadline);
    return false;
  }

  async function recordClaim(channel) {
    if (!contextAlive()) return;
    const { stats = {}, history = [] } = await chrome.storage.local.get(['stats', 'history']);
    const now = Date.now();
    const channels = stats.channels || {};
    if (channel) channels[channel] = (channels[channel] || 0) + 1;
    await chrome.storage.local.set({
      stats: {
        total: (stats.total || 0) + 1,
        lastClaimAt: now,
        lastChannel: channel,
        since: stats.since || now,
        channels,
      },
      history: [{ channel, at: now }, ...history].slice(0, HISTORY_LIMIT),
    });
  }

  async function claim(btn) {
    busy = true;
    try {
      await sleep(CLICK_DELAY_MIN + Math.random() * (CLICK_DELAY_MAX - CLICK_DELAY_MIN));
      // 等待期間可能被關閉、換台，或按鈕被 Twitch 重繪成新的元素，交給下一輪重新找。
      if (!enabled || !isVisible(btn)) return;
      const channel = currentChannel();
      btn.click();
      log('點擊寶箱', channel); // i18n-ignore：給開發者看的
      if (await waitUntilGone(btn)) {
        log('領取成功', channel); // i18n-ignore：給開發者看的
        await recordClaim(channel);
      } else {
        log('寶箱還在，稍後再試'); // i18n-ignore：給開發者看的
        retryAt = Date.now() + RETRY_AFTER_FAIL;
      }
    } catch (err) {
      log('領取時發生錯誤', err); // i18n-ignore：給開發者看的
    } finally {
      busy = false;
      queueCheck();
    }
  }

  function check() {
    checkQueued = false;
    if (!contextAlive()) return shutdown();
    trackChannel();
    if (!enabled || busy || Date.now() < retryAt) return;
    const [btn] = findBonusButtons();
    if (btn) claim(btn);
  }

  // 聊天室每秒會改動畫面很多次，把短時間內的變化合併成一次檢查。
  function queueCheck() {
    if (checkQueued) return;
    checkQueued = true;
    setTimeout(check, 250);
  }

  // 給彈出視窗顯示「目前分頁」的狀態，方便判斷為什麼沒領到。
  function getStatus() {
    trackChannel();
    return {
      channel: watching,
      enabled,
      watchingSince,
      hasSummary: [...document.querySelectorAll(SUMMARY_SELECTOR)].some(isVisible),
      hasBonus: findBonusButtons().length > 0,
      busy,
      retryIn: Math.max(0, retryAt - Date.now()),
    };
  }

  function shutdown() {
    if (observer) observer.disconnect();
    clearInterval(backupTimer);
    observer = null;
  }

  async function init() {
    try {
      const { enabled: saved } = await chrome.storage.local.get('enabled');
      enabled = saved !== false;
    } catch {
      // 讀不到設定就用預設值（開啟）
    }
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes.enabled) return;
      enabled = changes.enabled.newValue !== false;
      if (enabled) queueCheck();
    });
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (msg && msg.type === 'status') sendResponse(getStatus());
    });
    trackChannel();
    observer = new MutationObserver(queueCheck);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'aria-label', 'style', 'hidden'],
    });
    backupTimer = setInterval(queueCheck, BACKUP_INTERVAL);
    queueCheck();
  }

  init();
})();
