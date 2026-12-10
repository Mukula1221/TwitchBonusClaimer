// 測試用：在一般網頁裡模擬 chrome.storage 和 chrome.runtime，讓 content.js、popup.js 不用安裝也能載入。
(() => {
  const store = (window.__store = {});
  const listeners = [];
  const messageListeners = [];
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

  function notify(changes) {
    setTimeout(() => listeners.forEach((fn) => fn(changes, 'local')), 0);
  }

  window.chrome = {
    runtime: {
      id: 'test',
      onMessage: { addListener: (fn) => messageListeners.push(fn) },
    },
    // 同一頁裡沒有真的分頁，tabs.sendMessage 直接交給這一頁註冊的 onMessage。
    tabs: {
      async query() {
        return [{ id: 1 }];
      },
      sendMessage(tabId, msg) {
        return new Promise((resolve, reject) => {
          if (!messageListeners.length) return reject(new Error('Receiving end does not exist.'));
          messageListeners.forEach((fn) => fn(msg, {}, resolve));
        });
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
