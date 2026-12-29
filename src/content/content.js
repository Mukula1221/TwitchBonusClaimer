'use strict';
// 在 Twitch 實況台自動偵測「額外獎勵」寶箱並點擊領取。
// Twitch 是單頁應用，換台不會重新載入頁面，所以用 MutationObserver 一直盯著畫面變化。
(() => {
  // 點數區塊：聊天室輸入框下方、顯示目前點數的那一塊，寶箱就出現在它旁邊。
  const SUMMARY_SELECTOR = '.community-points-summary, [data-test-selector="community-points-summary"]';
  // 寶箱圖示的 class，不受介面語言影響，是主要的判斷依據。
  const BONUS_ICON_SELECTOR = '.claimable-bonus__icon';
  // 備用判斷：按鈕的 aria-label 會隨介面語言改變，只在點數區塊內比對，避免誤點其他按鈕。
  // 疊在影片上的聊天室，寶箱沒有上面那個 class，只能靠文字認。這些是 Twitch 網站 30 種語言的「Claim Bonus」（2026-12-29）。
  const BONUS_LABELS = [
    'Claim Bonus', '領取', '领取', 'ボーナスを受け取る', // i18n-ignore：比對 Twitch 網頁上的按鈕文字
    '보너스 받기', 'Bonus einfordern', 'Récupérer un bonus', 'Reclamar bonificación', 'Reclamar bono', 'Resgatar Bônus', 'Receber bónus',
    'Riscatta bonus', 'Получить бонус', 'Odbierz bonus', 'Bonusu al', 'เคลมโบนัส', 'Nhận thưởng', 'Bonus claimen', 'Hämta bonus', 'Få bonus',
    'Motta bonus', 'Lunasta bonus', 'Vyzvednout bonus', 'Vyzdvihnúť bonus', 'Bónusz igénylése', 'Obține bonusul', 'Получаване на бонус',
    'Забрати бонус', 'Διεκδίκηση μπόνους', 'المطالبة بالمكافأة',
  ];
  // 網址第一段是這些字時是 Twitch 自己的頁面，不是實況台。照 Twitch 網站的路由表列的（2026-12-29）。
  // 帳號只有英數字和底線，有連字號的（例如 annual-recap）不用列。
  const SITE_PAGES = new Set(
    (
      'activate auth beta bits broadcast charity collab collections creative directory downloads drops event extensions feed following giftcard gl hi home ' +
      'inventory jobs legal login lootcave music p partner payments prime privacy products profile rivals search settings signup sponsorships store stream subs ' +
      'subscriptions team teams turbo unsubscribe upload user videos wallet'
    ).split(' '),
  );

  const CLICK_DELAY_MIN = 800; // 看到寶箱後隨機等一下再點，比較像真人
  const CLICK_DELAY_MAX = 2500;
  const CONFIRM_TIMEOUT = 6000; // 點下去這麼久都沒反應，就當作沒點到
  const RESPONSE_TIMEOUT = 30000; // Twitch 收到後會先停用按鈕，最多等它回應這麼久
  const RETRY_AFTER_FAIL = 30000; // 沒領到就先休息，免得一直狂點；換台會重新計算
  const BACKUP_INTERVAL = 10000; // 背景分頁的畫面更新可能變慢，定時再檢查一次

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

  function hasIcon(el) {
    return el.matches(BONUS_ICON_SELECTOR) || Boolean(el.querySelector(BONUS_ICON_SELECTOR));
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

  // 網址第一段就是實況主帳號；彈出式聊天室是 /popout/<帳號>/chat，管理員的是 /popout/moderator/<帳號>/chat。
  // Twitch 不分大小寫，/Shroud 和 /shroud 是同一台，一律轉成小寫。
  function currentChannel() {
    const parts = location.pathname.toLowerCase().split('/').filter(Boolean);
    while (['popout', 'embed', 'moderator'].includes(parts[0])) parts.shift();
    const name = parts[0] || '';
    return /^\w+$/.test(name) && !SITE_PAGES.has(name) ? name : '';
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

  // 看點下去之後的結果：claimed 領到、failed Twitch 說失敗、stuck 沒反應。
  // Twitch 會先停用按鈕等回應。領到時恢復、淡出；失敗時恢復、拿掉寶箱圖示變成紅色，2 秒後一樣會消失。
  // 所以不能看到按鈕消失就算領到，要看恢復的那一刻圖示還在不在。
  function waitForResult(btn) {
    const hadIcon = hasIcon(btn);
    const startedAt = Date.now();
    let received = false; // 按鈕停用過，代表 Twitch 收到了
    return new Promise((resolve) => {
      const look = () => {
        const waited = Date.now() - startedAt;
        let result = '';
        if (btn.isConnected && hadIcon && !hasIcon(btn)) result = 'failed';
        else if (btn.isConnected && btn.disabled) {
          received = true;
          if (waited > RESPONSE_TIMEOUT) result = 'stuck';
        } else if (received || !isVisible(btn)) result = 'claimed';
        else if (waited > CONFIRM_TIMEOUT) result = 'stuck';
        if (!result) return;
        watcher.disconnect();
        clearInterval(timer);
        resolve(result);
      };
      // 失敗的樣子只留 2 秒，而背景分頁的計時器可能一分鐘才跑一次，所以按鈕一變就要看
      const watcher = new MutationObserver(look);
      watcher.observe(btn, { attributes: true, attributeFilter: ['class', 'disabled'], subtree: true });
      const timer = setInterval(look, 300);
    });
  }

  // 統計由背景程式寫，見 src/background/stats.js
  async function recordClaim(channel) {
    if (!contextAlive()) return;
    await chrome.runtime.sendMessage({ type: 'claim', channel, at: Date.now() });
  }

  async function claim(btn) {
    busy = true;
    try {
      await sleep(CLICK_DELAY_MIN + Math.random() * (CLICK_DELAY_MAX - CLICK_DELAY_MIN));
      // 等待期間可能被關閉、換台、使用者自己點了，或按鈕被 Twitch 重繪成新的元素，交給下一輪重新找。
      if (!enabled || btn.disabled || !isVisible(btn)) return;
      const channel = currentChannel();
      const outcome = waitForResult(btn); // 先開始看再點，才看得到按下去那一刻的變化
      btn.click();
      log('點擊寶箱', channel); // i18n-ignore：給開發者看的
      const result = await outcome;
      if (result === 'claimed') {
        log('領取成功', channel); // i18n-ignore：給開發者看的
        await recordClaim(channel);
      } else {
        log('沒有領到，稍後再試', result); // i18n-ignore：給開發者看的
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
