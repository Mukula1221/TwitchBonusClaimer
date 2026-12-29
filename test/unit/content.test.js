// 在 Twitch 頁面上領寶箱（src/content/content.js）和記統計（src/background/stats.js）。
// 假的寶箱照 Twitch 現在的行為，見 test/fake-chest.js。
const test = require('node:test');
const assert = require('node:assert/strict');
const { createBrowser } = require('./fake-browser');
const { createChest } = require('../fake-chest');

async function openChannel(t, pathname = '/streamer_a', options) {
  const browser = createBrowser(t, options);
  await browser.startBackground();
  return { browser, tab: await browser.openTwitch(pathname) };
}
const totalOf = (browser) => (browser.store.stats ? browser.store.stats.total : 0);

test('領到寶箱記一次，算在目前的實況台', async (t) => {
  const { browser, tab } = await openChannel(t);
  const chest = createChest({ parent: tab.summary });
  await browser.wait(5000);
  assert.equal(chest.clicks, 1);
  assert.equal(totalOf(browser), 1);
  assert.deepEqual(browser.store.stats.channels, { streamer_a: 1 });
  assert.equal(browser.store.stats.lastChannel, 'streamer_a');
});

// 疊在影片上的聊天室，寶箱沒有圖示的 class，只能靠按鈕文字認
for (const label of ['領取額外獎勵', 'ボーナスを受け取る', 'Bonus einfordern', '보너스 받기']) {
  test('沒有寶箱圖示時，靠按鈕文字也會領：' + label, async (t) => {
    const { browser, tab } = await openChannel(t);
    createChest({ parent: tab.summary, icon: false, label });
    await browser.wait(5000);
    assert.equal(totalOf(browser), 1);
  });
}

// 第二個是清單裡沒有的文字，只剩圖示可以判斷，跟認得文字時走的路不一樣
for (const label of ['Claim Bonus', '清單裡沒有的文字']) {
  for (const replyMs of [100, 400, 1500]) {
    test('Twitch 領取失敗不記次數，也不會馬上再點：' + label + '，' + replyMs + ' 毫秒回應', async (t) => {
      const { browser, tab } = await openChannel(t);
      const chest = createChest({ parent: tab.summary, reply: 'fail', replyMs, label });
      await browser.wait(10000);
      assert.equal(chest.button.isConnected, false);
      assert.equal(totalOf(browser), 0);
      assert.equal(chest.clicks, 1);
    });
  }
}

test('Twitch 回應得慢，等到真的領到才記', async (t) => {
  const { browser, tab } = await openChannel(t);
  createChest({ parent: tab.summary, replyMs: 10000 });
  await browser.wait(9000);
  assert.equal(totalOf(browser), 0);
  await browser.wait(3000);
  assert.equal(totalOf(browser), 1);
});

test('Twitch 一直不回應時會放棄，不記次數，之後的寶箱照樣領', async (t) => {
  const { browser, tab } = await openChannel(t);
  const stuck = createChest({ parent: tab.summary, reply: 'never' });
  await browser.wait(40000);
  assert.equal(totalOf(browser), 0);
  stuck.button.remove();
  createChest({ parent: tab.summary });
  await browser.wait(40000);
  assert.equal(totalOf(browser), 1);
});

test('點了完全沒反應時不記次數，30 秒後才再點一次', async (t) => {
  const { browser, tab } = await openChannel(t);
  const chest = createChest({ parent: tab.summary, reply: 'ignored' });
  await browser.wait(25000);
  assert.equal(chest.clicks, 1);
  await browser.wait(20000);
  assert.equal(chest.clicks, 2);
  assert.equal(totalOf(browser), 0);
});

test('等著要點的時候使用者自己點了，不再點也不記', async (t) => {
  const { browser, tab } = await openChannel(t);
  const chest = createChest({ parent: tab.summary, replyMs: 5000 });
  await browser.wait(500);
  chest.button.click();
  await browser.wait(9000);
  assert.equal(chest.clicks, 1);
  assert.equal(totalOf(browser), 0);
});

test('兩個分頁同時領到，兩次都要記', async (t) => {
  const { browser, tab } = await openChannel(t);
  const other = await browser.openTwitch('/streamer_b');
  createChest({ parent: tab.summary });
  createChest({ parent: other.summary });
  await browser.wait(5000);
  assert.equal(totalOf(browser), 2);
  assert.deepEqual(browser.store.stats.channels, { streamer_a: 1, streamer_b: 1 });
});

test('有一筆統計存不進去時，後面的照樣記', async (t) => {
  const { browser, tab } = await openChannel(t);
  browser.failSets = 1;
  createChest({ parent: tab.summary });
  await browser.wait(5000);
  assert.equal(totalOf(browser), 0);
  createChest({ parent: tab.summary });
  await browser.wait(5000);
  assert.equal(totalOf(browser), 1);
});

test('清掉舊版存的、沒有畫面在用的領取紀錄，統計留著', async (t) => {
  const stats = { total: 1, lastClaimAt: 1, lastChannel: 'a', since: 1, channels: { a: 1 } };
  const { browser } = await openChannel(t, '/streamer_a', { store: { stats, history: [{ channel: 'a', at: 1 }] } });
  assert.equal(browser.store.history, undefined);
  assert.deepEqual(browser.store.stats, stats);
});

test('分頁在背景、計時器一分鐘才跑一次時，一樣分得出領到和失敗', async (t) => {
  const { browser } = await openChannel(t);
  const lucky = await browser.openTwitch('/lucky', { throttled: true });
  const unlucky = await browser.openTwitch('/unlucky', { throttled: true });
  createChest({ parent: lucky.summary });
  createChest({ parent: unlucky.summary, reply: 'fail' });
  await browser.wait(5 * 60 * 1000, 100);
  assert.deepEqual(browser.store.stats.channels, { lucky: 1 });
});

test('網址大小寫不同算同一台，以前分開記的併在一起', async (t) => {
  const stats = { total: 3, lastClaimAt: 1, lastChannel: 'Streamer_A', since: 1, channels: { Streamer_A: 2, streamer_a: 1, other: 5 } };
  const { browser, tab } = await openChannel(t, '/STREAMER_A', { store: { stats } });
  createChest({ parent: tab.summary });
  await browser.wait(5000);
  assert.deepEqual(browser.store.stats.channels, { streamer_a: 4, other: 5 });
  assert.equal(totalOf(browser), 4);
  assert.equal(browser.store.stats.since, 1);
});

const PAGES = {
  '/streamer_a': 'streamer_a',
  '/streamer_a/videos': 'streamer_a',
  '/popout/streamer_a/chat': 'streamer_a',
  '/embed/streamer_a/chat': 'streamer_a',
  '/moderator/streamer_a': 'streamer_a',
  '/popout/moderator/streamer_a/chat': 'streamer_a',
  '/': '',
  '/moderator': '',
  '/directory': '',
  '/directory/following': '',
  '/videos/2345678901': '',
  '/settings/profile': '',
  '/search': '',
  '/drops/inventory': '',
  '/subscriptions': '',
  '/annual-recap': '',
};
for (const [pathname, channel] of Object.entries(PAGES)) {
  test('網址 ' + pathname + (channel ? ' 的實況台是 ' + channel : ' 不是實況台'), async (t) => {
    const { tab } = await openChannel(t, pathname);
    assert.equal((await tab.status()).channel, channel);
  });
}
