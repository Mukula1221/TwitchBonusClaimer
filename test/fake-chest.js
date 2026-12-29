// 假的 Twitch 寶箱，手動測試頁和單元測試共用。行為照 Twitch 網站的寶箱按鈕（2026-12-29 的程式）：
//   按下去先停用，等 Twitch 回應
//   領到：恢復，淡出 0.3 秒後從畫面上拿掉
//   失敗：恢復，變成沒有寶箱圖示的紅色按鈕，2 秒後才淡出拿掉
// Twitch 改版時先改這裡，再看哪些測試沒過。
(() => {
  const FADE_MS = 300;
  const ERROR_MS = 2000;

  // reply：ok 領到、fail 領取失敗、never 一直不回應、ignored 按了完全沒反應
  function createChest({ parent, reply = 'ok', replyMs = 400, label = 'Claim Bonus', icon = true }) {
    const document = parent.ownerDocument;
    const button = document.createElement('button');
    button.setAttribute('aria-label', label);
    const picture = document.createElement('div');
    if (icon) picture.className = 'claimable-bonus__icon';
    picture.textContent = '🎁';
    button.append(picture);

    const chest = { button, clicks: 0, claimed: 0 };
    const fadeOut = () => setTimeout(() => button.remove(), FADE_MS);
    button.addEventListener('click', () => {
      chest.clicks++;
      if (reply === 'ignored') return;
      button.disabled = true;
      if (reply === 'never') return;
      setTimeout(() => {
        button.disabled = false;
        if (reply === 'ok') {
          chest.claimed++;
          fadeOut();
          return;
        }
        picture.className = '';
        button.style.background = '#e91916';
        setTimeout(fadeOut, ERROR_MS);
      }, replyMs);
    });
    parent.append(button);
    return chest;
  }

  if (typeof module === 'object') module.exports = { createChest };
  else window.createChest = createChest;
})();
