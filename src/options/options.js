'use strict';
// 設定頁：選語言、檢查新版、看版本紀錄。從彈出視窗最下面的「設定」打開。
(() => {
  const { t, i18nLocales, chosenLocale, rememberLocale, pickLocale, formatLang } = TBC.i18n;
  const update = TBC.update;
  const $ = (id) => document.getElementById(id);

  // 語言選單上每種語言用它自己的寫法，看不懂目前介面語言的人也找得到
  const LANGUAGE_NAMES = {
    zh_TW: '繁體中文', // i18n-ignore：語言自己的名稱
    nan_TW: '台語', // i18n-ignore：語言自己的名稱
    zh_CN: '简体中文', // i18n-ignore：語言自己的名稱
    en: 'English',
    ja: '日本語', // i18n-ignore：語言自己的名稱
    ko: '한국어',
    de: 'Deutsch',
    fr: 'Français',
    es: 'Español',
    pt_BR: 'Português (Brasil)',
    it: 'Italiano',
    ru: 'Русский',
    pl: 'Polski',
    tr: 'Türkçe',
    th: 'ไทย',
    vi: 'Tiếng Việt',
    id: 'Bahasa Indonesia',
  };

  // 翻譯 key 要寫死，tools/check.js 才找得到有用到哪些
  const CHANNEL_TEXT = {
    github: () => t('opt_channel_github'),
    firefox: () => t('opt_channel_firefox'),
    dev: () => t('opt_channel_dev'),
    store: () => t('opt_channel_store'),
  };
  const ERROR_TEXT = {
    upd_err_bad_reply: () => t('upd_err_bad_reply'),
    upd_err_offline: () => t('upd_err_offline'),
    upd_err_busy: () => t('upd_err_busy'),
    upd_err_http: (status) => t('upd_err_http', status),
  };

  async function initLanguage() {
    const select = $('lang');
    const option = (value, text) => {
      const el = document.createElement('option');
      el.value = value;
      el.textContent = text;
      return el;
    };
    select.append(option('auto', t('opt_lang_auto')), ...i18nLocales().map((loc) => option(loc, LANGUAGE_NAMES[loc])));
    select.value = (await chosenLocale()) || 'auto';
    select.addEventListener('change', async () => {
      const locale = select.value === 'auto' ? null : select.value;
      if (locale) await chrome.storage.local.set({ uiLanguage: locale });
      else await chrome.storage.local.remove('uiLanguage');
      rememberLocale(locale);
      location.reload();
    });
  }

  const formatTime = (ts) => new Date(ts).toLocaleString(formatLang(), { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  let status = null;
  let checking = false;

  function renderUpdate() {
    if (!status) return;
    const { channel, current, latest, available, errorKey, errorArg, checkedAt } = status;
    $('updateCurrent').textContent = t('pop_version', current);
    $('updateChannel').textContent = CHANNEL_TEXT[channel]();

    const state = $('updateState');
    state.className = '';
    if (checking) state.textContent = t('opt_update_checking');
    else if (channel === 'store') state.textContent = '';
    else if (available) {
      state.textContent = t('opt_update_available', latest.version);
      state.className = 'available';
    } else if (ERROR_TEXT[errorKey]) {
      state.textContent = ERROR_TEXT[errorKey](errorArg);
      state.className = 'failed';
    } else state.textContent = checkedAt ? t('opt_update_latest') : t('opt_update_never');
    $('updateCheckedAt').textContent = checkedAt && channel !== 'store' ? t('opt_update_checked_at', formatTime(checkedAt)) : '';

    $('updateCheckNow').hidden = channel === 'store';
    $('updateCheckNow').disabled = checking;

    $('updateGet').hidden = !available;
    $('updateDownload').hidden = !(available && latest.zipUrl);
    $('updatePage').hidden = !(available && latest.pageUrl);
    const firefox = TBC.platform.engine() === 'firefox';
    $('updateSteps').textContent = firefox ? t('opt_update_steps_firefox') : t('opt_update_steps_chromium');
    $('updateExtensions').hidden = !TBC.platform.canOpenExtensionsPage();

    // 只有 GitHub 版會每天自動問。Firefox 暫時載入和開發版要自己按，商店版由商店更新。
    $('updateAutoRow').hidden = !status.release;
    $('updateAuto').checked = status.auto;
    const note = channel === 'store' ? t('opt_update_store_note') : status.release ? '' : t('opt_update_manual_note');
    $('updateNote').textContent = note;
    $('updateNote').hidden = !note;
  }

  async function refreshUpdate() {
    status = await update.updateStatus();
    renderUpdate();
  }

  async function checkNow() {
    checking = true;
    renderUpdate();
    try {
      await update.checkUpdate();
    } catch (err) {
      // 商店版會丟 upd_err_store，按鈕已經藏起來，這裡只是保險
      console.warn('[Twitch 寶箱自動領取] 檢查新版失敗', err); // i18n-ignore：給開發者看的
    } finally {
      checking = false;
      await refreshUpdate();
    }
  }

  function initUpdate() {
    $('updateCheckNow').addEventListener('click', checkNow);
    $('updateAuto').addEventListener('change', (e) => chrome.storage.local.set({ updateCheck: e.target.checked }));
    $('updateDownload').addEventListener('click', () => status && status.latest && status.latest.zipUrl && chrome.tabs.create({ url: status.latest.zipUrl }));
    $('updatePage').addEventListener('click', () => status && status.latest && status.latest.pageUrl && chrome.tabs.create({ url: status.latest.pageUrl }));
    // chrome:// 的頁面網頁連不過去，擴充功能可以用 tabs.create 開。Edge 會自己轉到 edge://extensions。
    $('updateExtensions').addEventListener('click', () => chrome.tabs.create({ url: 'chrome://extensions/?id=' + chrome.runtime.id }));
    // 背景程式在別的時間點查到新版時，畫面跟著更新
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && (changes.updateInfo || changes.updateCheck)) refreshUpdate();
    });
    refreshUpdate();
  }

  function renderChangelog() {
    const box = $('changelog');
    for (const entry of TBC.changelog) {
      const h3 = document.createElement('h3');
      const date = document.createElement('span');
      date.className = 'date';
      date.textContent = new Date(entry.date + 'T12:00:00').toLocaleDateString(formatLang());
      h3.append(entry.version, date);
      const list = (lines, className) => {
        const ul = document.createElement('ul');
        if (className) ul.className = className;
        for (const line of lines) {
          const li = document.createElement('li');
          li.textContent = line;
          ul.append(li);
        }
        return ul;
      };
      box.append(h3, list(pickLocale(entry.items)));
      if (entry.notes) box.append(list(pickLocale(entry.notes), 'notes'));
    }
  }

  $('repo').href = update.REPO_URL;
  initLanguage();
  initUpdate();
  renderChangelog();
})();
