// 打包（tools/build.js）：三種版本的 manifest 差在哪裡，以及跟 src/shared/update.js 寫死的 ID、檔名對得上。
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { targetManifest, backgroundScripts, RELEASE_KEY, TARGETS } = require('../../tools/build');
const { zipName, firefoxZipName, readManifest } = require('../../tools/lib/project');
const { loadUpdate } = require('./load-update');

test('只有 GitHub 版有 key，商店版和 Firefox 版沒有', () => {
  assert.equal(targetManifest('github').key, RELEASE_KEY);
  assert.equal('key' in targetManifest('chromium-store'), false);
  assert.equal('key' in targetManifest('firefox'), false);
  assert.equal('key' in readManifest(), false);
});

test('Firefox 版的背景程式改列在 background.scripts，順序是 importScripts 的檔在前、background.js 最後', () => {
  const m = targetManifest('firefox');
  assert.equal(m.background.service_worker, undefined);
  assert.deepEqual(m.background.scripts, ['src/shared/update.js', 'src/background/stats.js', 'src/background/background.js']);
  assert.deepEqual(backgroundScripts(), m.background.scripts);
});

test('Firefox 版不在私密視窗執行、沒有 minimum_chrome_version、有固定的 gecko.id', () => {
  const m = targetManifest('firefox');
  assert.equal(m.incognito, 'not_allowed');
  assert.equal('minimum_chrome_version' in m, false);
  assert.equal(m.browser_specific_settings.gecko.strict_min_version, '140.0');
  assert.deepEqual(m.browser_specific_settings.gecko.data_collection_permissions.required, ['none']);
});

test('三種版本要的權限一樣', () => {
  const perms = (m) => JSON.stringify([m.permissions || [], m.host_permissions || []]);
  for (const target of Object.keys(TARGETS)) assert.equal(perms(targetManifest(target)), perms(readManifest()), target);
});

test('update.js 寫死的 ID 跟打包用的公鑰、Firefox 的 gecko.id 一樣', () => {
  const { update } = loadUpdate();
  const der = Buffer.from(RELEASE_KEY, 'base64');
  const id = crypto
    .createHash('sha256')
    .update(der)
    .digest('hex')
    .slice(0, 32)
    .replace(/./g, (h) => String.fromCharCode(97 + parseInt(h, 16)));
  assert.equal(update.RELEASE_ID, id);
  assert.equal(update.FIREFOX_ID, targetManifest('firefox').browser_specific_settings.gecko.id);
});

test('update.js 找的 zip 檔名跟打包出來的一樣', () => {
  const { update } = loadUpdate();
  assert.equal(update.CHANNELS.github.zip('1.2.3'), zipName('1.2.3'));
  assert.equal(update.CHANNELS.firefox.zip('1.2.3'), firefoxZipName('1.2.3'));
});
