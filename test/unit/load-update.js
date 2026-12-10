// 在 Node 裡載入 src/shared/update.js，chrome API 和 fetch 換成假的。
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const FILE = path.join(__dirname, '..', '..', 'src', 'shared', 'update.js');

// options：
//   self：chrome.management.getSelf() 回傳的 { installType, id }，預設是 GitHub 版
//   store：storage.local 一開始的內容
//   fetch：假的 fetch
function loadUpdate(options = {}) {
  const sandbox = { console, URL, AbortSignal, Date, Promise, Error, TypeError, SyntaxError };
  vm.createContext(sandbox);
  sandbox.globalThis = sandbox;
  // RELEASE_ID 要先載入一次才知道，預設的 GitHub 版用 null 代表「用 RELEASE_ID」
  const self = options.self || { installType: 'development', id: null };
  const store = { ...(options.store || {}) };
  sandbox.chrome = {
    runtime: {
      get id() {
        return self.id || sandbox.TBC.update.RELEASE_ID;
      },
      getManifest: () => ({ version: '1.2.0' }),
    },
    management: {
      getSelf: async () => ({ installType: self.installType, id: self.id || sandbox.TBC.update.RELEASE_ID }),
    },
    storage: {
      local: {
        get: async (keys) => Object.fromEntries([].concat(keys).filter((k) => k in store).map((k) => [k, structuredClone(store[k])])),
        set: async (items) => Object.assign(store, structuredClone(items)),
      },
    },
  };
  sandbox.fetch =
    options.fetch ||
    (async () => {
      throw new Error('這個測試沒有準備 fetch');
    });
  vm.runInContext(fs.readFileSync(FILE, 'utf8'), sandbox, { filename: FILE });
  return { update: sandbox.TBC.update, store };
}

module.exports = { loadUpdate };
