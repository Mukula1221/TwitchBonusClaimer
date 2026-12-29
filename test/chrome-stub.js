// 測試用：在一般網頁裡模擬 chrome.* API，讓 content.js、彈出視窗、設定頁不用安裝也能載入。
// 介面語言用網址的 ?lang=en 指定，沒給就是繁體中文。
(() => {
  const store = (window.__store = {});
  const listeners = [];
  const messageListeners = [];
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

  function notify(changes) {
    setTimeout(() => listeners.forEach((fn) => fn(changes, 'local')), 0);
  }

  // 同一頁裡沒有真的分頁和背景程式，兩種 sendMessage 都直接交給這一頁註冊的 onMessage
  const deliver = (msg) =>
    new Promise((resolve, reject) => {
      if (!messageListeners.length) return reject(new Error('Receiving end does not exist.'));
      messageListeners.forEach((fn) => fn(msg, {}, resolve));
    });

  // 翻譯檔是同一個網站上的檔案，同步讀，跟擴充功能裡 chrome.i18n 一樣一載入就能用
  function readJson(url) {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url, false);
    xhr.send();
    return JSON.parse(xhr.responseText);
  }
  const locale = new URLSearchParams(location.search).get('lang') || 'zh_TW';
  const messages = readJson('/_locales/' + locale + '/messages.json');
  const manifest = readJson('/manifest.json');

  window.chrome = {
    runtime: {
      id: 'test',
      getURL: (p) => '/' + p.replace(/^\//, ''),
      getManifest: () => manifest,
      openOptionsPage: () => console.log('openOptionsPage'),
      onMessage: { addListener: (fn) => messageListeners.push(fn) },
      sendMessage: (msg) => deliver(msg),
    },
    i18n: {
      getMessage(key, subs = []) {
        const entry = messages[key];
        return entry ? entry.message.replace(/\$(\$|[1-9])/g, (m, d) => (d === '$' ? '$' : subs[d - 1] ?? '')) : '';
      },
    },
    management: {
      async getSelf() {
        return { installType: 'development', id: 'test' };
      },
    },
    tabs: {
      async query() {
        return [{ id: 1 }];
      },
      sendMessage: (tabId, msg) => deliver(msg),
      async create({ url }) {
        console.log('tabs.create', url);
      },
    },
    storage: {
      local: {
        async get(keys) {
          const list = keys == null ? Object.keys(store) : [].concat(keys);
          const out = {};
          for (const k of list) if (k in store) out[k] = clone(store[k]);
          return out;
        },
        async set(items) {
          const changes = {};
          for (const [k, v] of Object.entries(items)) {
            changes[k] = { oldValue: clone(store[k]), newValue: clone(v) };
            store[k] = clone(v);
          }
          notify(changes);
        },
        async remove(keys) {
          const changes = {};
          for (const k of [].concat(keys)) {
            if (!(k in store)) continue;
            changes[k] = { oldValue: clone(store[k]) };
            delete store[k];
          }
          notify(changes);
        },
      },
      onChanged: { addListener: (fn) => listeners.push(fn) },
    },
  };
})();
