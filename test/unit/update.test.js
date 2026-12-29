// 檢查新版（src/shared/update.js）：比版本號、只收照版本號組出來的網址、GitHub 回應異常時的處理。
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadUpdate } = require('./load-update');

const REPO = 'https://github.com/Mukula1221/TwitchBonusClaimer/releases/';

function release(version, extra = {}) {
  return {
    tag_name: 'v' + version,
    published_at: '2026-12-11T00:00:00Z',
    html_url: REPO + 'tag/v' + version,
    assets: [{ name: 'twitch-bonus-claimer-' + version + '.zip', browser_download_url: REPO + 'download/v' + version + '/twitch-bonus-claimer-' + version + '.zip' }],
    ...extra,
  };
}

test('compareVersions 逐碼比數字，不是比字串', () => {
  const { update } = loadUpdate();
  assert.ok(update.compareVersions('1.10.0', '1.9.9') > 0);
  assert.ok(update.compareVersions('1.2.0', '1.2.1') < 0);
  assert.equal(update.compareVersions('1.2.0', '1.2.0'), 0);
});

test('releaseUrl 只收照版本號組出來、完全相等的網址', () => {
  const { update } = loadUpdate();
  const zip = REPO + 'download/v1.3.0/twitch-bonus-claimer-1.3.0.zip';
  assert.equal(update.releaseUrl(zip, 'download', '1.3.0', 'github'), zip);
  assert.equal(update.releaseUrl(REPO + 'tag/v1.3.0', 'tag', '1.3.0', 'github'), REPO + 'tag/v1.3.0');
  assert.equal(update.releaseUrl(REPO + 'download/v1.3.0/..;/..;/evil/x.zip', 'download', '1.3.0', 'github'), '');
  assert.equal(update.releaseUrl(zip.replace('Mukula1221', 'someone'), 'download', '1.3.0', 'github'), '');
  assert.equal(update.releaseUrl(zip, 'download', '1.3.0/..;', 'github'), '');
  assert.equal(update.releaseUrl(zip, 'download', '1.3.0', 'store'), '');
});

test('releaseUrl 的 Firefox 版要找 -firefox.zip', () => {
  const { update } = loadUpdate();
  const zip = REPO + 'download/v1.3.0/twitch-bonus-claimer-1.3.0-firefox.zip';
  assert.equal(update.releaseUrl(zip, 'download', '1.3.0', 'firefox'), zip);
  assert.equal(update.releaseUrl(zip, 'download', '1.3.0', 'github'), '');
});

test('parseRelease 拿出版本號和這個安裝方式要下載的 zip', () => {
  const { update } = loadUpdate();
  const r = update.parseRelease(release('1.3.0'), 'github');
  assert.equal(r.version, '1.3.0');
  assert.equal(r.pageUrl, REPO + 'tag/v1.3.0');
  assert.equal(r.zipUrl, REPO + 'download/v1.3.0/twitch-bonus-claimer-1.3.0.zip');
  assert.equal(r.publishedAt, Date.parse('2026-12-11T00:00:00Z'));
});

test('parseRelease 遇到不是版本號的標籤丟 upd_err_bad_reply', () => {
  const { update } = loadUpdate();
  assert.throws(() => update.parseRelease(release('1.3.0', { tag_name: 'latest' }), 'github'), (err) => err.key === 'upd_err_bad_reply');
});

test('parseRelease 的下載網址指到別的地方時不給 zipUrl', () => {
  const { update } = loadUpdate();
  const data = release('1.3.0');
  data.assets[0].browser_download_url = 'https://example.com/twitch-bonus-claimer-1.3.0.zip';
  assert.equal(update.parseRelease(data, 'github').zipUrl, '');
});

test('releaseChannel 用安裝方式和 ID 分出四種', async () => {
  const cases = [
    [{ installType: 'development', id: loadUpdate().update.RELEASE_ID }, 'github'],
    [{ installType: 'development', id: loadUpdate().update.FIREFOX_ID }, 'firefox'],
    [{ installType: 'development', id: 'abcdefghijklmnopabcdefghijklmnop' }, 'dev'],
    [{ installType: 'normal', id: loadUpdate().update.RELEASE_ID }, 'store'],
  ];
  for (const [self, expected] of cases) {
    const { update } = loadUpdate({ self });
    assert.equal(await update.releaseChannel(), expected);
  }
});

test('checkUpdate 查到新版時存進 updateInfo', async () => {
  const { update, store } = loadUpdate({ fetch: async () => ({ status: 200, ok: true, json: async () => release('1.3.0') }) });
  await update.checkUpdate();
  assert.equal(store.updateInfo.latest.version, '1.3.0');
  assert.equal(store.updateInfo.errorKey, '');
  assert.ok(store.updateInfo.checkedAt > 0);
});

test('checkUpdate 被 GitHub 限流（403）時存 upd_err_busy，保留上次知道的新版', async () => {
  const previous = { version: '1.2.5', publishedAt: 1, pageUrl: REPO + 'tag/v1.2.5', zipUrl: '' };
  const { update, store } = loadUpdate({
    store: { updateInfo: { checkedAt: 1, latest: previous, errorKey: '' } },
    fetch: async () => ({ status: 403, ok: false, json: async () => ({}) }),
  });
  await update.checkUpdate();
  assert.equal(store.updateInfo.errorKey, 'upd_err_busy');
  assert.deepEqual(store.updateInfo.latest, previous);
});

test('checkUpdate 連不上時存 upd_err_offline', async () => {
  const { update, store } = loadUpdate({
    fetch: async () => {
      throw new TypeError('Failed to fetch');
    },
  });
  await update.checkUpdate();
  assert.equal(store.updateInfo.errorKey, 'upd_err_offline');
  assert.equal(store.updateInfo.latest, null);
});

test('checkUpdate 遇到其他 HTTP 錯誤時存 upd_err_http 和狀態碼', async () => {
  const { update, store } = loadUpdate({ fetch: async () => ({ status: 500, ok: false, json: async () => ({}) }) });
  await update.checkUpdate();
  assert.equal(store.updateInfo.errorKey, 'upd_err_http');
  assert.equal(store.updateInfo.errorArg, '500');
});

test('checkUpdate 收到不是 JSON 的回應時存 upd_err_bad_reply', async () => {
  const { update, store } = loadUpdate({
    fetch: async () => ({
      status: 200,
      ok: true,
      json: async () => {
        throw new SyntaxError('Unexpected token');
      },
    }),
  });
  await update.checkUpdate();
  assert.equal(store.updateInfo.errorKey, 'upd_err_bad_reply');
});

test('checkUpdate 遇到 404 時存 upd_err_not_found，之前知道的新版也下載不到了，不留著', async () => {
  const { update, store } = loadUpdate({
    store: { updateInfo: { checkedAt: 1, latest: { version: '1.2.5', publishedAt: 1, pageUrl: '', zipUrl: '' }, errorKey: '' } },
    fetch: async () => ({ status: 404, ok: false, json: async () => ({ message: 'Not Found' }) }),
  });
  await update.checkUpdate();
  assert.equal(store.updateInfo.errorKey, 'upd_err_not_found');
  assert.equal(store.updateInfo.latest, null);
});

test('商店版不連 GitHub', async () => {
  let called = false;
  const { update } = loadUpdate({
    self: { installType: 'normal', id: 'x' },
    fetch: async () => {
      called = true;
    },
  });
  await assert.rejects(update.checkUpdate(), (err) => err.key === 'upd_err_store');
  assert.equal(called, false);
});

test('updateStatus 重新檢查存起來的網址，被改過的不回傳', async () => {
  const { update } = loadUpdate({
    store: { updateInfo: { checkedAt: 5, errorKey: '', latest: { version: '1.3.0', publishedAt: 1, pageUrl: 'https://example.com/', zipUrl: REPO + 'download/v1.3.0/twitch-bonus-claimer-1.3.0.zip' } } },
  });
  const s = await update.updateStatus();
  assert.equal(s.available, true);
  assert.equal(s.latest.pageUrl, '');
  assert.equal(s.latest.zipUrl, REPO + 'download/v1.3.0/twitch-bonus-claimer-1.3.0.zip');
  assert.equal(s.current, '1.2.0');
  assert.equal(s.auto, true);
});

test('updateTick 一天內檢查過就不再問', async () => {
  let calls = 0;
  const { update } = loadUpdate({
    store: { updateInfo: { checkedAt: Date.now() - 60 * 1000, latest: null, errorKey: '' } },
    fetch: async () => {
      calls++;
      return { status: 404, ok: false, json: async () => ({}) };
    },
  });
  await update.updateTick();
  assert.equal(calls, 0);
});

test('updateTick 關掉每天自動檢查時不問', async () => {
  let calls = 0;
  const { update } = loadUpdate({
    store: { updateCheck: false },
    fetch: async () => {
      calls++;
      return { status: 404, ok: false, json: async () => ({}) };
    },
  });
  await update.updateTick();
  assert.equal(calls, 0);
});
