// 單元測試用的假瀏覽器：storage、訊息、alarms、分頁都在記憶體裡，跑的是 src/ 真的程式。
// 時間用 node:test 的假計時器，等 30 秒不用真的等。
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { FakeDocument, parseHtml } = require('./fake-dom');

const ROOT = path.join(__dirname, '..', '..');
const readText = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const EXT_ORIGIN = 'chrome-extension://test';
const GITHUB_ID = 'cgbpjlcckngaleddhcfhiohbhlbmpfdk';

// 讓已經排好的非同步工作都跑完
async function settle() {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setImmediate(resolve));
}

// options：
//   id：擴充功能 ID，預設是 GitHub 版。給別的就是開發版
//   store：storage.local 一開始的內容
//   fetch：假的 fetch，預設是 GitHub 上沒有更新的版本
//   locale：瀏覽器的語言，_locales/ 底下的資料夾名稱
function createBrowser(t, options = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: Date.UTC(2026, 11, 29, 4) });
  const version = JSON.parse(readText('manifest.json')).version;
  const messages = JSON.parse(readText('_locales/' + (options.locale || 'zh_TW') + '/messages.json'));
  const browser = { store: structuredClone(options.store || {}), opened: [], warnings: [], asked: 0, failSets: 0, activeTab: null, stayAwake: false };
  const alarms = new Map();
  const messageListeners = [];
  const alarmListeners = [];
  const changeListeners = [];
  let answer = options.fetch || (async () => ({ status: 200, ok: true, json: async () => ({ tag_name: 'v' + version, assets: [] }) }));

  const notify = (changes) => queueMicrotask(() => changeListeners.forEach((fn) => fn(changes, 'local')));
  const storage = {
    async get(keys) {
      const wanted = keys == null ? Object.keys(browser.store) : [].concat(keys);
      return structuredClone(Object.fromEntries(wanted.filter((k) => k in browser.store).map((k) => [k, browser.store[k]])));
    },
    async set(items) {
      if (browser.failSets > 0) {
        browser.failSets--;
        throw new Error('存不進去');
      }
      const changes = Object.fromEntries(Object.entries(items).map(([k, v]) => [k, { oldValue: browser.store[k], newValue: structuredClone(v) }]));
      Object.assign(browser.store, structuredClone(items));
      notify(changes);
    },
    async remove(keys) {
      const gone = [].concat(keys).filter((k) => k in browser.store);
      const changes = Object.fromEntries(gone.map((k) => [k, { oldValue: browser.store[k] }]));
      for (const k of gone) delete browser.store[k];
      notify(changes);
    },
  };

  // 跟真的一樣：沒有人聽、或聽的人都不回答，就丟錯
  const deliver = (listeners, message) =>
    new Promise((resolve, reject) => {
      const willAnswer = listeners.map((fn) => {
        let answered = false;
        const later = fn(structuredClone(message), {}, (reply) => ((answered = true), resolve(structuredClone(reply))));
        return answered || later === true;
      });
      if (!willAnswer.includes(true)) reject(new Error('Could not establish connection. Receiving end does not exist.'));
    });

  const chromeFor = (tab) => ({
    runtime: {
      id: options.id || GITHUB_ID,
      getURL: (p) => EXT_ORIGIN + '/' + p,
      getManifest: () => ({ version }),
      openOptionsPage: () => browser.opened.push('options'),
      sendMessage: (message) => deliver(messageListeners, message),
      onMessage: { addListener: (fn) => (tab ? tab.listeners : messageListeners).push(fn) },
    },
    storage: { local: storage, onChanged: { addListener: (fn) => changeListeners.push(fn) } },
    management: { getSelf: async () => ({ installType: 'development' }) },
    i18n: { getMessage: (key, subs = []) => (messages[key] ? messages[key].message.replace(/\$([1-9])/g, (m, n) => subs[n - 1] ?? '') : '') },
    tabs: {
      create: async ({ url }) => browser.opened.push(url),
      query: async () => (browser.activeTab ? [{ id: 1 }] : []),
      sendMessage: (id, message) => deliver(browser.activeTab.listeners, message),
    },
    alarms: {
      get: async (name) => alarms.get(name),
      // 跟真的一樣，同名的會換掉原本那個
      create: async (name, info) => {
        if (alarms.has(name)) clearTimeout(alarms.get(name).timer);
        alarms.set(name, { ...info });
        schedule(name, info.delayInMinutes ?? info.periodInMinutes);
      },
      onAlarm: { addListener: (fn) => alarmListeners.push(fn) },
    },
  });

  // 每個分頁、背景程式、擴充功能的畫面各有自己的全域，跟真的瀏覽器一樣
  const createContext = (globals) => {
    const context = vm.createContext({
      console: { debug() {}, warn: (...args) => browser.warnings.push(args.join(' ')) },
      setTimeout: (...args) => setTimeout(...args),
      clearTimeout: (id) => clearTimeout(id),
      setInterval: (...args) => setInterval(...args),
      clearInterval: (id) => clearInterval(id),
      fetch: async (...args) => (browser.asked++, answer(...args)),
      getComputedStyle: (el) => ({ visibility: el.style.visibility || 'visible' }),
      ...{ Date, URL, AbortSignal, Error, TypeError, SyntaxError },
      ...globals,
    });
    context.self = context;
    // 看到寶箱後隨機等的那段時間固定用最短的，才算得出什麼時候會點
    vm.runInContext('Math.random = () => 0', context);
    return { context, run: (rel) => vm.runInContext(readText(rel), context, { filename: rel }) };
  };

  // 背景程式閒置就會停掉，被叫醒時從頭跑一遍，再收到叫醒它的事件。stayAwake 是剛好還醒著，只收到事件
  const runBackground = () => {
    messageListeners.length = 0;
    alarmListeners.length = 0;
    const { run, context } = createContext({ chrome: chromeFor() });
    context.importScripts = (rel) => run(path.posix.join('src/background', rel));
    run('src/background/background.js');
  };
  function schedule(name, minutes) {
    const alarm = alarms.get(name);
    alarm.timer = setTimeout(() => {
      if (alarm.periodInMinutes) schedule(name, alarm.periodInMinutes);
      else alarms.delete(name);
      if (!browser.stayAwake) runBackground();
      alarmListeners.forEach((fn) => fn({ name }));
    }, minutes * 60 * 1000);
  }

  return Object.assign(browser, {
    // 換掉 GitHub 的回應
    github: (fn) => (answer = fn),

    async startBackground() {
      runBackground();
      await settle();
    },

    // 開一個 Twitch 分頁，裡面有點數區塊，寶箱用 test/fake-chest.js 放進 summary。
    // throttled：分頁放在背景太久，瀏覽器讓它的計時器一分鐘才跑一次
    async openTwitch(pathname, { throttled = false } = {}) {
      const document = new FakeDocument();
      const summary = document.createElement('div');
      summary.className = 'community-points-summary';
      document.body.append(summary);
      const tab = { document, summary, listeners: [] };
      const slow = {
        setTimeout: (fn, ms) => setTimeout(fn, Math.ceil(ms / 60000) * 60000),
        setInterval: (fn, ms) => setInterval(fn, Math.ceil(ms / 60000) * 60000),
      };
      const { run } = createContext({ chrome: chromeFor(tab), document, MutationObserver: document.MutationObserver, location: { pathname }, ...(throttled ? slow : {}) });
      browser.activeTab = tab;
      run('src/content/content.js');
      await settle();
      tab.status = () => deliver(tab.listeners, { type: 'status' });
      return tab;
    },

    // 打開彈出視窗或設定頁，照 HTML 裡的順序載入程式
    async openPage(rel) {
      const document = parseHtml(readText(rel));
      const { run } = createContext({
        chrome: chromeFor(),
        document,
        location: { href: EXT_ORIGIN + '/' + rel, protocol: 'chrome-extension:', reload() {} },
        localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      });
      for (const script of document.querySelectorAll('script')) run(path.posix.join(path.posix.dirname(rel), script.getAttribute('src')));
      await settle();
      return { document, $: (id) => document.getElementById(id), message: (key) => messages[key].message };
    },

    // 時間往前走，每走一步讓非同步工作跑完一次。要等很久時把 step 放大
    async wait(ms, step = 50) {
      for (let left = ms; left > 0; left -= step) {
        t.mock.timers.tick(Math.min(step, left));
        await settle();
      }
    },
  });
}

module.exports = { ROOT, readText, createBrowser, settle };
