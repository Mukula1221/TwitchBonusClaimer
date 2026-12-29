'use strict';
// 工具列彈出視窗：開關自動領取、顯示領取統計和目前分頁的狀況。
(() => {
  const { t, tn, formatLang, formatNumber, formatDuration } = TBC.i18n;
  const POINTS_PER_CLAIM = 50;

  const $ = (id) => document.getElementById(id);

  function timeAgo(ts) {
    const sec = Math.round((Date.now() - ts) / 1000);
    if (sec < 60) return t('time_just_now');
    if (sec < 3600) return tn('time_minutes_ago', Math.floor(sec / 60));
    if (sec < 86400) return tn('time_hours_ago', Math.floor(sec / 3600));
    return new Date(ts).toLocaleString(formatLang(), { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function stayText(minutes) {
    if (minutes < 1) return t('pop_time_under_minute');
    return minutes < 60 ? tn('pop_time_minutes', minutes) : formatDuration(minutes);
  }

  function renderEnabled(enabled) {
    $('enabled').checked = enabled;
    const status = $('status');
    status.textContent = enabled ? t('pop_status_on') : t('pop_status_off');
    status.classList.toggle('on', enabled);
  }

  function renderStats(stats = {}) {
    const total = stats.total || 0;
    $('total').textContent = formatNumber(total);
    $('points').textContent = formatNumber(total * POINTS_PER_CLAIM);
    $('last').textContent = stats.lastClaimAt ? t('pop_last', stats.lastChannel || t('pop_unknown_channel'), timeAgo(stats.lastClaimAt)) : t('pop_no_claims');
    $('since').textContent = stats.since ? t('pop_since', new Date(stats.since).toLocaleDateString(formatLang())) : '';

    const list = $('channels');
    list.replaceChildren();
    const entries = Object.entries(stats.channels || {}).sort((a, b) => b[1] - a[1]);
    if (!entries.length) {
      const li = document.createElement('li');
      li.className = 'muted';
      li.textContent = t('pop_no_data');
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
      num.textContent = tn('pop_count', count);
      li.append(link, num);
      list.append(li);
    }
  }

  // 「目前分頁」那一塊改了報讀軟體就會唸，沒變時不要重寫，免得每 2 秒唸一次
  function setLine(id, text, tone = '') {
    const el = $(id);
    if (el.textContent !== text) el.textContent = text;
    el.className = tone;
  }

  // 問目前分頁的內容腳本狀況；沒有回應代表不是 Twitch，或分頁在安裝前就開著還沒重新整理。
  async function renderTab() {
    let status = null;
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab) status = await chrome.tabs.sendMessage(tab.id, { type: 'status' });
    } catch {
      // 這個分頁沒有執行內容腳本，下面會顯示「沒有在執行」
    }
    const ready = Boolean(status && status.channel);
    $('tab-message').hidden = ready;
    $('tab-info').hidden = !ready;
    if (!status) {
      setLine('tab-message', t('pop_tab_not_running'), 'muted');
      return;
    }
    if (!status.channel) {
      setLine('tab-message', t('pop_tab_not_channel'), 'muted');
      return;
    }
    const minutes = Math.floor((Date.now() - status.watchingSince) / 60000);
    setLine('tab-channel', status.channel);
    setLine('tab-time', stayText(minutes));
    if (status.hasSummary) setLine('tab-summary', t('pop_summary_found'), 'ok');
    else setLine('tab-summary', t('pop_summary_missing'), 'warn');
    if (!status.enabled) setLine('tab-bonus', t('pop_bonus_paused'), 'warn');
    else if (status.busy) setLine('tab-bonus', t('pop_bonus_claiming'), 'ok');
    else if (status.retryIn > 0) setLine('tab-bonus', tn('pop_bonus_retry', Math.ceil(status.retryIn / 1000)), 'warn');
    else if (status.hasBonus) setLine('tab-bonus', t('pop_bonus_found'), 'ok');
    else setLine('tab-bonus', t('pop_bonus_waiting'));
  }

  // 背景程式查到有新版時，上方多一行提示
  function renderUpdate(updateInfo) {
    const latest = updateInfo && updateInfo.latest;
    const current = chrome.runtime.getManifest().version;
    const available = Boolean(latest && TBC.update.compareVersions(latest.version, current) > 0);
    $('update').hidden = !available;
    if (available) $('update').textContent = t('pop_update_available', latest.version);
  }

  async function load() {
    const { enabled, stats, updateInfo } = await chrome.storage.local.get(['enabled', 'stats', 'updateInfo']);
    renderEnabled(enabled !== false);
    renderStats(stats);
    renderUpdate(updateInfo);
  }

  $('enabled').addEventListener('change', (e) => {
    chrome.storage.local.set({ enabled: e.target.checked });
  });

  // 重設要按兩次，避免不小心清掉統計。連點兩下的第二下（detail 是 2）和按住 Enter 不放，都不算第二次。
  let resetTimer = null;
  $('reset').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.repeat) e.preventDefault();
  });
  $('reset').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    if (!btn.classList.contains('confirm')) {
      btn.classList.add('confirm');
      btn.textContent = t('pop_reset_confirm');
      resetTimer = setTimeout(() => {
        btn.classList.remove('confirm');
        btn.textContent = t('pop_reset');
      }, 3000);
      return;
    }
    if (e.detail > 1) return;
    clearTimeout(resetTimer);
    btn.classList.remove('confirm');
    btn.textContent = t('pop_reset');
    await chrome.storage.local.remove('stats');
  });

  const openSettings = () => chrome.runtime.openOptionsPage();
  $('settings').addEventListener('click', openSettings);
  $('update').addEventListener('click', openSettings);
  $('version').textContent = t('pop_version', chrome.runtime.getManifest().version);

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.enabled) renderEnabled(changes.enabled.newValue !== false);
    if (changes.stats) renderStats(changes.stats.newValue);
    if (changes.updateInfo) renderUpdate(changes.updateInfo.newValue);
  });

  load();
  renderTab();
  setInterval(renderTab, 2000);
})();
