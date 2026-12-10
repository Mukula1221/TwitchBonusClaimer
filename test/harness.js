// 模擬 Twitch 的點數區塊，逐一驗證 content.js 的偵測與點擊行為。
let summary = document.querySelector('.community-points-summary');
const outside = document.getElementById('outside');
const channel = location.pathname.split('/').filter(Boolean)[0];
let balanceClicks = 0;
let failures = 0;
document.getElementById('balance').addEventListener('click', () => balanceClicks++);

function report(name, ok, detail = '') {
  const li = document.createElement('li');
  li.className = ok ? 'pass' : 'fail';
  li.textContent = `${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `（${detail}）` : ''}`;
  document.getElementById('results').append(li);
  if (!ok) failures++;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, timeout) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (fn()) return true;
    await sleep(100);
  }
  return fn();
}
const total = () => (window.__store.stats && window.__store.stats.total) || 0;
const channelCount = (name) => ((window.__store.stats && window.__store.stats.channels) || {})[name] || 0;

// 建立寶箱按鈕。vanish 為 true 時點擊後會像真的一樣消失（Twitch 會換成「+50」動畫）。
function addBonus({ parent = summary, withIcon = true, label = 'Claim Bonus', vanish = true } = {}) {
  const btn = document.createElement('button');
  btn.setAttribute('aria-label', label);
  btn.textContent = '🎁';
  if (withIcon) {
    const icon = document.createElement('div');
    icon.className = 'claimable-bonus__icon';
    btn.append(icon);
  }
  btn.clicks = 0;
  btn.addEventListener('click', () => {
    btn.clicks++;
    if (vanish) setTimeout(() => btn.remove(), 200);
  });
  parent.append(btn);
  return btn;
}

async function run() {
  let btn = addBonus();
  const start = performance.now();
  await waitFor(() => btn.clicks > 0, 5000);
  const delay = performance.now() - start;
  let ok = await waitFor(() => !btn.isConnected, 2000);
  report('有寶箱圖示的按鈕會被點擊並消失', ok && btn.clicks === 1, `點擊 ${btn.clicks} 次`);
  report('看到寶箱後隨機等 0.8～2.5 秒才點', delay >= 800 && delay <= 3200, `${Math.round(delay)} ms`);
  await waitFor(() => total() === 1, 2000);
  report('領取後統計 +1，並記到目前實況台', total() === 1 && channelCount(channel) === 1, `${channel}: ${channelCount(channel)}`);

  btn = addBonus({ withIcon: false, label: '領取額外獎勵' });
  ok = await waitFor(() => !btn.isConnected, 5000);
  await waitFor(() => total() === 2, 2000);
  report('沒有圖示 class 時，點數區塊內的中文「領取」按鈕也會被點擊', ok && total() === 2, `統計 ${total()}`);

  const stray = addBonus({ parent: outside, withIcon: false, label: '領取額外獎勵' });
  await sleep(4000);
  report('點數區塊外的「領取」按鈕不會被誤點', stray.clicks === 0, `點擊 ${stray.clicks} 次`);
  stray.remove();
  report('點數餘額按鈕從沒被點過', balanceClicks === 0, `點擊 ${balanceClicks} 次`);

  // 換台時可能殘留上一台藏起來的寶箱，而且排在畫面最前面。
  const ghost = document.createElement('div');
  ghost.style.display = 'none';
  document.body.prepend(ghost);
  const stale = addBonus({ parent: ghost, vanish: false });
  btn = addBonus();
  ok = await waitFor(() => !btn.isConnected, 5000);
  await waitFor(() => total() === 3, 2000);
  report('看不到的舊寶箱不會擋住真正的寶箱', ok && stale.clicks === 0 && total() === 3, `舊的點擊 ${stale.clicks} 次、統計 ${total()}`);
  ghost.remove();

  await chrome.storage.local.set({ enabled: false });
  btn = addBonus();
  await sleep(4000);
  report('暫停時不會點擊寶箱', btn.clicks === 0, `點擊 ${btn.clicks} 次`);
  await chrome.storage.local.set({ enabled: true });
  ok = await waitFor(() => !btn.isConnected, 5000);
  await waitFor(() => total() === 4, 2000);
  report('重新開啟後馬上領取剛才的寶箱', ok && total() === 4, `統計 ${total()}`);

  btn = addBonus({ vanish: false });
  await sleep(12000);
  report('點了寶箱沒消失：不計次，也不會一直狂點', btn.clicks === 1 && total() === 4, `點擊 ${btn.clicks} 次、統計 ${total()}`);
  btn.remove();

  // 模擬從左側欄換台：網址改變、點數區塊整個換成新的。這時還在上一台的 30 秒重試等待中。
  history.pushState({}, '', '/otherstreamer');
  const next = document.createElement('div');
  next.className = 'community-points-summary';
  next.innerHTML = '<button aria-label="點數餘額">0 點</button>';
  summary.replaceWith(next);
  summary = next;
  btn = addBonus();
  ok = await waitFor(() => !btn.isConnected, 5000);
  await waitFor(() => total() === 5, 2000);
  report('換台後不用等上一台的重試時間，新寶箱照樣領取', ok && channelCount('otherstreamer') === 1, `otherstreamer: ${channelCount('otherstreamer')}`);

  const status = await chrome.tabs.sendMessage(1, { type: 'status' });
  report(
    '彈出視窗查得到目前分頁的狀態',
    status.channel === 'otherstreamer' && status.hasSummary && !status.hasBonus && status.enabled && status.retryIn === 0,
    JSON.stringify(status),
  );

  const log = window.__store.history || [];
  report('領取紀錄依時間由新到舊', log.length === 5 && log[0].channel === 'otherstreamer' && log[0].at >= log[4].at, `${log.length} 筆`);

  document.getElementById('done').textContent = failures ? `完成：${failures} 項失敗` : '完成：全部通過';
  document.title = failures ? 'FAIL' : 'PASS';
}

run();
