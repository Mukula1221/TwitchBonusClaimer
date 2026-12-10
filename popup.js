// 工具列彈出視窗：開關自動領取、顯示領取統計。
const POINTS_PER_CLAIM = 50;
const CHANNEL_LIMIT = 8;

const $ = (id) => document.getElementById(id);

function timeAgo(ts) {
  const sec = Math.round((Date.now() - ts) / 1000);
  if (sec < 60) return '剛剛';
  if (sec < 3600) return `${Math.floor(sec / 60)} 分鐘前`;
  if (sec < 86400) return `${Math.floor(sec / 3600)} 小時前`;
  return new Date(ts).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function renderEnabled(enabled) {
  $('enabled').checked = enabled;
  const status = $('status');
  status.textContent = enabled ? '運作中：開著 Twitch 實況台就會自動領取寶箱' : '已暫停，不會自動點擊寶箱';
  status.classList.toggle('on', enabled);
}

function renderStats(stats = {}) {
  const total = stats.total || 0;
  $('total').textContent = total.toLocaleString('zh-TW');
  $('points').textContent = (total * POINTS_PER_CLAIM).toLocaleString('zh-TW');
  $('last').textContent = stats.lastClaimAt
    ? `最近一次：${stats.lastChannel || '未知實況台'}・${timeAgo(stats.lastClaimAt)}`
    : '還沒有領取紀錄。到實況台待一陣子，寶箱出現就會自動領取。';
  $('since').textContent = stats.since
    ? `自 ${new Date(stats.since).toLocaleDateString('zh-TW')} 起統計`
    : '';

  const list = $('channels');
  list.replaceChildren();
  const entries = Object.entries(stats.channels || {}).sort((a, b) => b[1] - a[1]).slice(0, CHANNEL_LIMIT);
  if (!entries.length) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = '尚無資料';
    list.append(li);
    return;
  }
  for (const [channel, count] of entries) {
    const li = document.createElement('li');
    const link = document.createElement('a');
    link.href = `https://www.twitch.tv/${encodeURIComponent(channel)}`;
    link.target = '_blank';
    link.textContent = channel;
    const num = document.createElement('span');
    num.className = 'count';
    num.textContent = `${count} 次`;
    li.append(link, num);
    list.append(li);
  }
}

function setLine(id, text, tone = '') {
  const el = $(id);
  el.textContent = text;
  el.className = tone;
}

// 問目前分頁的內容腳本狀況；沒有回應代表不是 Twitch，或分頁在安裝前就開著還沒重新整理。
async function renderTab() {
  let status = null;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) status = await chrome.tabs.sendMessage(tab.id, { type: 'status' });
  } catch {
    // 這個分頁沒有執行內容腳本
  }
  const ready = Boolean(status && status.channel);
  $('tab-message').hidden = ready;
  $('tab-info').hidden = !ready;
  if (!status) {
    $('tab-message').textContent = '這個分頁沒有在執行。如果是 Twitch 分頁，請重新整理頁面（安裝或更新擴充功能前就開著的分頁都要重新整理）。';
    return;
  }
  if (!status.channel) {
    $('tab-message').textContent = '目前不在實況台頁面。';
    return;
  }
  const minutes = Math.floor((Date.now() - status.watchingSince) / 60000);
  setLine('tab-channel', status.channel);
  setLine('tab-time', minutes < 1 ? '不到 1 分鐘' : `約 ${minutes} 分鐘`);
  if (status.hasSummary) setLine('tab-summary', '找到了', 'ok');
  else setLine('tab-summary', '找不到：請確認已登入，且聊天室沒有收起來', 'warn');
  if (!status.enabled) setLine('tab-bonus', '已暫停', 'warn');
  else if (status.busy) setLine('tab-bonus', '偵測到寶箱，領取中…', 'ok');
  else if (status.retryIn > 0) setLine('tab-bonus', `點了沒反應，${Math.ceil(status.retryIn / 1000)} 秒後重試`, 'warn');
  else if (status.hasBonus) setLine('tab-bonus', '偵測到寶箱', 'ok');
  else setLine('tab-bonus', '還沒出現（同一台約每 15 分鐘一次）');
}

async function load() {
  const { enabled, stats } = await chrome.storage.local.get(['enabled', 'stats']);
  renderEnabled(enabled !== false);
  renderStats(stats);
}

$('enabled').addEventListener('change', (e) => {
  chrome.storage.local.set({ enabled: e.target.checked });
});

// 重設要按兩次，避免不小心清掉統計。
let resetTimer = null;
$('reset').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  if (!btn.classList.contains('confirm')) {
    btn.classList.add('confirm');
    btn.textContent = '再按一次確認';
    resetTimer = setTimeout(() => {
      btn.classList.remove('confirm');
      btn.textContent = '重設統計';
    }, 3000);
    return;
  }
  clearTimeout(resetTimer);
  btn.classList.remove('confirm');
  btn.textContent = '重設統計';
  await chrome.storage.local.remove(['stats', 'history']);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.enabled) renderEnabled(changes.enabled.newValue !== false);
  if (changes.stats) renderStats(changes.stats.newValue);
});

load();
renderTab();
setInterval(renderTab, 2000);
