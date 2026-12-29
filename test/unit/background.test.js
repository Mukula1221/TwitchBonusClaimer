// 背景程式（src/background/background.js）什麼時候問 GitHub 有沒有新版。
const test = require('node:test');
const assert = require('node:assert/strict');
const { createBrowser } = require('./fake-browser');

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const offline = async () => {
  throw new TypeError('Failed to fetch');
};
const noRelease = async () => ({ status: 404, ok: false, json: async () => ({}) });

async function start(t, options) {
  const browser = createBrowser(t, options);
  await browser.startBackground();
  return browser;
}

test('問到之後，滿一天才再問', async (t) => {
  const browser = await start(t);
  assert.equal(browser.asked, 1);
  await browser.wait(23 * HOUR, MINUTE);
  assert.equal(browser.asked, 1);
  await browser.wait(2 * HOUR, MINUTE);
  assert.equal(browser.asked, 2);
});

// 電腦剛喚醒、網路還沒接上時計時器就會響，每次都等一天的話可能一直問不到
test('沒有網路時每半小時再問一次，問到之後恢復一天一次', async (t) => {
  const browser = await start(t, { fetch: offline });
  assert.equal(browser.asked, 1);
  await browser.wait(29 * MINUTE, MINUTE);
  assert.equal(browser.asked, 1);
  await browser.wait(2 * MINUTE, MINUTE);
  assert.equal(browser.asked, 2);
  browser.github(async () => ({ status: 200, ok: true, json: async () => ({ tag_name: 'v99.0.0', assets: [] }) }));
  await browser.wait(30 * MINUTE, MINUTE);
  assert.equal(browser.asked, 3);
  assert.equal(browser.store.updateInfo.latest.version, '99.0.0');
  await browser.wait(12 * HOUR, MINUTE);
  assert.equal(browser.asked, 3);
});

test('重試的時間到了、背景程式剛好還醒著，一樣會再問', async (t) => {
  const browser = await start(t, { fetch: offline });
  browser.stayAwake = true;
  await browser.wait(31 * MINUTE, MINUTE);
  assert.equal(browser.asked, 2);
});

// 不是一時連不上，早點再問也沒用
test('GitHub 上沒有發布的版本時，一樣滿一天才再問', async (t) => {
  const browser = await start(t, { fetch: noRelease });
  await browser.wait(23 * HOUR, MINUTE);
  assert.equal(browser.asked, 1);
});

test('關掉每天自動檢查就都不問', async (t) => {
  const browser = await start(t, { fetch: offline, store: { updateCheck: false } });
  await browser.wait(25 * HOUR, MINUTE);
  assert.equal(browser.asked, 0);
});
