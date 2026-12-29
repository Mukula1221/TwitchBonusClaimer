'use strict';
// 介面文字的多國語系：從 _locales/<語言>/messages.json 拿文字。
// 設定頁可以指定語言，存在 storage 的 uiLanguage。沒指定就照瀏覽器的介面語言，瀏覽器語言不在 i18nLocales() 裡時用英文。
// 瀏覽器沒有台語介面，台語（nan_TW）只能從設定頁選，Chrome 也不會自己挑 _locales/nan_TW。
//
// HTML：<span data-i18n="ext_name">Twitch 寶箱自動領取</span>。屬性用 data-i18n-title、data-i18n-aria-label。
// 程式：t('ext_name')。有替換值的寫 t(key, 值1, 值2)，訊息裡用 $1、$2 對應。
// 有數量的用 tn('pop_count', 數量)，翻譯檔要有 _one 和 _other，俄文、波蘭文這些還要 _few、_many。
(() => {
  const TBC = (globalThis.TBC ??= {});
  if (TBC.i18n) return;

  // chrome.i18n 只會照瀏覽器的語言，指定了別的語言時改查 messages。forced 是 i18nLocales() 其中一個，沒指定是 null。
  const state = { forced: null, messages: null };

  // 要跟 tools/lib/i18n-check.js 的 LOCALES 一樣，tools/check.js 會比對
  function i18nLocales() {
    return ['zh_TW', 'nan_TW', 'zh_CN', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'pt_BR', 'it', 'ru', 'pl', 'tr', 'th', 'vi', 'id'];
  }

  // $1～$9 換成替換值、$$ 換成 $，跟 chrome.i18n.getMessage 一樣
  function fillMessage(message, subs) {
    return message.replace(/\$(\$|[1-9])/g, (m, d) => (d === '$' ? '$' : d <= subs.length ? String(subs[d - 1]) : ''));
  }

  // 找不到翻譯時顯示 key 本身，畫面上才看得出漏了哪一個
  function t(key, ...subs) {
    let text;
    if (state.messages) {
      const entry = state.messages[key];
      text = entry ? fillMessage(entry.message, subs) : '';
    } else {
      text = chrome.i18n.getMessage(key, subs.map(String));
    }
    if (!text) {
      console.warn('缺少翻譯：' + key); // i18n-ignore：給開發者看的
      return key;
    }
    return text;
  }

  function hasMessage(key) {
    return state.messages ? Boolean(state.messages[key]) : Boolean(chrome.i18n.getMessage(key));
  }

  // 照各語言的文法挑寫法（Intl.PluralRules）：英文 key_one 給 1，key_other 給其他數量。
  // 俄文 key_one 給 1、21，key_few 給 2～4、22～24，key_many 給 0、5～20。
  // 翻譯檔沒有挑到的那一種時，1 用 key_one、其他用 key_other。數量本身是第一個替換值 $1。
  function tn(key, count, ...subs) {
    const form = key + '_' + new Intl.PluralRules(formatLang()).select(count);
    return t(hasMessage(form) ? form : key + (count === 1 ? '_one' : '_other'), formatNumber(count), ...subs);
  }

  // 瀏覽器自己挑的是哪一份翻譯，i18nLocales() 其中一個
  function browserLocale() {
    return chrome.i18n.getMessage('locale_code') || 'en';
  }

  function uiLocale() {
    return state.forced || browserLocale();
  }

  // 一筆資料帶好幾種語言的（changelog.js 只寫繁中、英文、日文），挑目前語言那份，沒有就用英文
  function pickLocale(byLocale) {
    return byLocale[uiLocale()] || byLocale.en || byLocale.zh_TW;
  }

  // 介面語言的 BCP 47 寫法，給 html 的 lang 用，例如 zh-Hant-TW、nan-Hant-TW
  function uiLang() {
    return state.messages ? state.messages.lang_tag.message : chrome.i18n.getMessage('lang_tag') || 'en';
  }

  // 日期、數字的格式和單複數規則跟著介面語言。瀏覽器沒有台語的格式，台語改用台灣華語的格式。
  function formatLang() {
    const lang = uiLang();
    return lang.startsWith('nan') ? 'zh-Hant-TW' : lang;
  }

  function formatNumber(n) {
    return Number(n).toLocaleString(formatLang());
  }

  // 「3 小時 7 分鐘」這種寫法。單位和單複數由瀏覽器照介面語言產生，不用翻譯
  function formatDuration(minutes) {
    const part = (value, unit) => new Intl.NumberFormat(formatLang(), { style: 'unit', unit, unitDisplay: 'long' }).format(value);
    const hours = part(Math.floor(minutes / 60), 'hour');
    return minutes % 60 ? hours + ' ' + part(minutes % 60, 'minute') : hours;
  }

  // 改用指定語言的翻譯。locale 是 null、或跟瀏覽器挑的一樣時，回到 chrome.i18n。
  function useLocale(locale, messages) {
    const forced = locale && messages && locale !== browserLocale();
    state.forced = forced ? locale : null;
    state.messages = forced ? messages : null;
  }

  // storage 裡記的指定語言，沒指定或不認得的回傳 null
  async function chosenLocale() {
    const { uiLanguage } = await chrome.storage.local.get('uiLanguage');
    return i18nLocales().includes(uiLanguage) ? uiLanguage : null;
  }

  // 彈出視窗、設定頁一打開就要用對的語言畫，等 storage 回來會先閃一下別的語言，
  // 所以換語言時另外在 localStorage 存一份。真正以 storage 為準，對不上時見下面自動套用那段。
  function rememberLocale(locale) {
    if (locale) localStorage.setItem('tbc.uiLanguage', locale);
    else localStorage.removeItem('tbc.uiLanguage');
  }

  function localeUrl(locale) {
    return chrome.runtime.getURL('_locales/' + locale + '/messages.json');
  }

  // 程式產生的區塊也可以傳進來套用，root 自己帶 data-i18n 的也算
  function applyI18n(root = document) {
    const all = (selector) => [...(root.matches && root.matches(selector) ? [root] : []), ...root.querySelectorAll(selector)];
    for (const el of all('[data-i18n]')) el.textContent = t(el.dataset.i18n);
    for (const [prop, attr] of [
      ['i18nTitle', 'title'],
      ['i18nAriaLabel', 'aria-label'],
    ]) {
      const selector = '[data-' + prop.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()) + ']';
      for (const el of all(selector)) el.setAttribute(attr, t(el.dataset[prop]));
    }
  }

  // 只在擴充功能自己的頁面自動套用。content.js 跑在 Twitch 的網頁上，不載入這個檔。
  // 測試頁（popup-preview.html）不是擴充功能頁面，由測試頁自己呼叫 applyI18n。
  if (TBC.platform.isExtensionPage()) {
    const remembered = localStorage.getItem('tbc.uiLanguage');
    if (i18nLocales().includes(remembered) && remembered !== browserLocale()) {
      // 翻譯檔是擴充功能自己的檔案，同步讀很快，畫面才不會先畫成別的語言
      const xhr = new XMLHttpRequest();
      xhr.open('GET', localeUrl(remembered), false);
      xhr.send();
      useLocale(remembered, JSON.parse(xhr.responseText));
    }
    document.documentElement.lang = uiLang();
    applyI18n();
    // localStorage 跟 storage 對不上時（例如其中一邊被清掉），以 storage 為準，更新後重新整理這一頁
    chosenLocale().then((locale) => {
      if ((locale || null) === (i18nLocales().includes(remembered) ? remembered : null)) return;
      rememberLocale(locale);
      location.reload();
    });
  }

  TBC.i18n = { i18nLocales, fillMessage, t, hasMessage, tn, browserLocale, uiLocale, pickLocale, uiLang, formatLang, formatNumber, formatDuration, useLocale, chosenLocale, rememberLocale, localeUrl, applyI18n };
})();
