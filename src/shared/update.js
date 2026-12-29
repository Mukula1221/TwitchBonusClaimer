'use strict';
// 到 GitHub 檢查有沒有新版。背景程式每天叫一次，設定頁按「立即檢查」也呼叫這裡。
(() => {
  const TBC = (globalThis.TBC ??= {});
  if (TBC.update) return;

  // 到 GitHub 的 Releases 問最新的版本號。只送一個不帶 cookie 的 GET，不會送出統計或設定。
  // 瀏覽器不讓「載入解壓縮」裝的擴充功能自己換掉檔案，所以這裡只負責知道有沒有新版、給下載網址，載入新版要使用者自己按。

  // repo 要是公開的，沒登入的人才問得到 Releases。repo 改名或搬家要改這裡。
  const UPDATE_REPO = 'Mukula1221/TwitchBonusClaimer';
  const REPO_URL = 'https://github.com/' + UPDATE_REPO;
  const UPDATE_API = 'https://api.github.com/repos/' + UPDATE_REPO + '/releases/latest';

  // GitHub 版 zip 的 manifest 有固定的公鑰，ID 一定是這個，見 tools/build.js 的 RELEASE_KEY
  const RELEASE_ID = 'cgbpjlcckngaleddhcfhiohbhlbmpfdk';

  // Firefox 版的 ID 是 platforms/firefox/manifest.json 的 gecko.id，改那邊要一起改，單元測試會比對
  const FIREFOX_ID = '{d3ad9772-dbcc-4e7a-8dcc-b3e3e6b0ff5f}';

  const UPDATE_TIMEOUT_MS = 15000;
  const DAY_MS = 24 * 60 * 60 * 1000;
  // 沒問到（連不上、GitHub 出錯）時，隔幾分鐘再問一次
  const RETRY_MINUTES = 30;
  const SEMVER = /^\d+\.\d+\.\d+$/;

  // 自己載入的版本：用 ID 認出是哪一種、有新版時下載 Releases 上的哪個檔、會不會每天自動問。
  //   github：從 Releases 下載、Edge 和 Chrome 載入解壓縮的正式版。
  //   firefox：Firefox 暫時載入的 Firefox 版，按「立即檢查」才問。
  //   dev：直接載入原始碼資料夾的開發版，ID 跟著資料夾變，表裡不寫 id。用 git 更新，按「立即檢查」才問。
  // 從商店裝的不在表裡：商店會自己更新，完全不連 GitHub。
  // zip 檔名要跟 tools/lib/project.js 的 zipName、firefoxZipName 一樣，單元測試會比對。
  const CHANNELS = {
    github: { id: RELEASE_ID, zip: (version) => 'twitch-bonus-claimer-' + version + '.zip', autoCheck: true },
    firefox: { id: FIREFOX_ID, zip: (version) => 'twitch-bonus-claimer-' + version + '-firefox.zip', autoCheck: false },
    dev: { id: null, zip: (version) => 'twitch-bonus-claimer-' + version + '.zip', autoCheck: false },
  };

  // 錯誤帶的是翻譯 key，畫面顯示時再翻。背景程式不用知道使用者選的語言。
  function updateError(key, arg = '') {
    const err = new Error(key);
    err.key = key;
    err.arg = arg;
    return err;
  }

  // 回傳 store，或 CHANNELS 裡的名稱。
  // management.getSelf 不用另外要 management 權限。installType 是 development 代表載入解壓縮或 Firefox 暫時載入。
  async function releaseChannel() {
    const self = await chrome.management.getSelf();
    if (self.installType !== 'development') return 'store';
    return Object.keys(CHANNELS).find((name) => CHANNELS[name].id === chrome.runtime.id) || 'dev';
  }

  function autoChecks(channel) {
    return Boolean(CHANNELS[channel] && CHANNELS[channel].autoCheck);
  }

  function compareVersions(a, b) {
    const x = a.split('.').map(Number);
    const y = b.split('.').map(Number);
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
    return 0;
  }

  // 網址只收「照版本號組出來」的那一個，字串完全相等才算。
  // 不能只比對開頭：GitHub 的伺服器會把 ..;/ 當成往上一層，new URL() 卻不會，開頭對的網址照樣下載到別的 repo。
  // 版本號也存在 storage.local，先檢查格式，塞了 ..;/ 的版本號組不出合格的網址。
  function releaseUrl(raw, kind, version, channel) {
    if (typeof raw !== 'string' || !SEMVER.test(version) || !CHANNELS[channel]) return '';
    const base = REPO_URL + '/releases/';
    const expected = kind === 'tag' ? base + 'tag/v' + version : base + 'download/v' + version + '/' + CHANNELS[channel].zip(version);
    return raw === expected ? raw : '';
  }

  // GitHub 的 /releases/latest 只會回正式發布的版本，草稿和預先發行版不算
  function parseRelease(data, channel) {
    const version = String((data && data.tag_name) || '').replace(/^v/, '');
    if (!SEMVER.test(version)) throw updateError('upd_err_bad_reply');
    const zipName = CHANNELS[channel].zip(version);
    const asset = (Array.isArray(data.assets) ? data.assets : []).find((a) => a && a.name === zipName);
    return {
      version,
      publishedAt: Date.parse(data.published_at) || 0,
      pageUrl: releaseUrl(data.html_url, 'tag', version, channel),
      zipUrl: asset ? releaseUrl(asset.browser_download_url, 'download', version, channel) : '',
    };
  }

  // 自己丟的錯誤帶 key；回的不是 JSON 是 SyntaxError；連不上、逾時是 TypeError、DOMException
  function errorOf(err) {
    if (err && err.key) return { errorKey: err.key, errorArg: err.arg || '' };
    if (err instanceof SyntaxError) return { errorKey: 'upd_err_bad_reply', errorArg: '' };
    return { errorKey: 'upd_err_offline', errorArg: '' };
  }

  // 結果存在 storage.local 的 updateInfo：{ checkedAt, latest: { version, publishedAt, pageUrl, zipUrl } | null, errorKey, errorArg }
  async function checkUpdateOnce() {
    const channel = await releaseChannel();
    if (channel === 'store') throw updateError('upd_err_store');
    const { updateInfo } = await chrome.storage.local.get('updateInfo');
    const info = { checkedAt: Date.now(), latest: null, errorKey: '', errorArg: '' };
    try {
      const res = await fetch(UPDATE_API, {
        headers: { Accept: 'application/vnd.github+json' },
        credentials: 'omit',
        cache: 'no-store',
        signal: AbortSignal.timeout(UPDATE_TIMEOUT_MS),
      });
      // 404 是還沒發布過正式版，或 repo 不是公開的。之前知道的新版也下載不到了，不留著
      if (res.status === 404) info.errorKey = 'upd_err_not_found';
      else {
        if (res.status === 403 || res.status === 429) throw updateError('upd_err_busy');
        if (!res.ok) throw updateError('upd_err_http', String(res.status));
        info.latest = parseRelease(await res.json(), channel);
      }
    } catch (err) {
      Object.assign(info, errorOf(err));
      // 這次沒問到就沿用上次知道的新版，提醒不會因為一時連不上就消失
      info.latest = (updateInfo && updateInfo.latest) || null;
    }
    await chrome.storage.local.set({ updateInfo: info });
    return info;
  }

  // 同一頁連按「立即檢查」時共用同一次。設定頁和背景程式各載入一份這個檔，剛好同時檢查的話會各問一次
  let updateRun = null;

  function checkUpdate() {
    if (!updateRun) updateRun = checkUpdateOnce().finally(() => (updateRun = null));
    return updateRun;
  }

  // 每天自動檢查的開關，沒設定過算開著
  async function autoCheckEnabled() {
    const { updateCheck } = await chrome.storage.local.get('updateCheck');
    return updateCheck !== false;
  }

  async function updateStatus() {
    const { updateInfo } = await chrome.storage.local.get('updateInfo');
    const info = updateInfo || { checkedAt: 0, latest: null, errorKey: '', errorArg: '' };
    const current = chrome.runtime.getManifest().version;
    const channel = await releaseChannel();
    // 網址存在 storage.local，不是這次剛從 GitHub 收的。回給畫面前再檢查一次，存的資料被改過也不會指到別的網站。
    const latest = info.latest
      ? { ...info.latest, pageUrl: releaseUrl(info.latest.pageUrl, 'tag', info.latest.version, channel), zipUrl: releaseUrl(info.latest.zipUrl, 'download', info.latest.version, channel) }
      : null;
    return {
      auto: await autoCheckEnabled(),
      channel,
      // 會不會每天自動問。設定頁照這個決定「每天自動檢查」要不要顯示。
      release: autoChecks(channel),
      current,
      checkedAt: info.checkedAt || 0,
      errorKey: info.errorKey || '',
      errorArg: info.errorArg || '',
      latest,
      available: Boolean(latest && SEMVER.test(latest.version) && compareVersions(latest.version, current) > 0),
    };
  }

  // 過一陣子再問可能就問得到的錯誤。找不到發布的版本不算，早點再問也一樣
  const worthRetry = (info) => Boolean(info.errorKey) && info.errorKey !== 'upd_err_not_found';

  // 背景程式每次醒來都看一次，距離上次檢查超過一天才問。關機、瀏覽器沒開錯過的，下次醒來就補。
  // 上次沒問到的話不用等一天，過 RETRY_MINUTES 就再問。回傳 true 代表這次沒問到，要排時間再問。
  async function updateTick() {
    if (!(await autoCheckEnabled()) || !autoChecks(await releaseChannel())) return false;
    const { updateInfo } = await chrome.storage.local.get('updateInfo');
    const wait = updateInfo && worthRetry(updateInfo) ? RETRY_MINUTES * 60 * 1000 : DAY_MS;
    if (updateInfo && Math.abs(Date.now() - updateInfo.checkedAt) < wait) return false;
    return worthRetry(await checkUpdate());
  }

  TBC.update = { UPDATE_REPO, REPO_URL, RELEASE_ID, FIREFOX_ID, CHANNELS, RETRY_MINUTES, SEMVER, compareVersions, releaseUrl, parseRelease, releaseChannel, checkUpdate, updateStatus, updateTick };
})();
