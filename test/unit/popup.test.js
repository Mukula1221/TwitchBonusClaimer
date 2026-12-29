// 彈出視窗（src/popup/popup.js）：重設統計、停留時間。
const test = require('node:test');
const assert = require('node:assert/strict');
const { createBrowser } = require('./fake-browser');
const { userClick, pressEnter } = require('./fake-dom');

const STATS = { total: 12, lastClaimAt: 1, lastChannel: 'streamer_a', since: 1, channels: { streamer_a: 12 } };

async function openPopup(t) {
  const browser = createBrowser(t, { store: { stats: STATS } });
  const { $ } = await browser.openPage('src/popup/popup.html');
  return { browser, $, reset: $('reset') };
}

test('按一次「重設統計」只會問，3 秒沒再按就恢復', async (t) => {
  const { browser, reset } = await openPopup(t);
  userClick(reset);
  await browser.wait(100);
  assert.equal(reset.textContent, '再按一次確認');
  await browser.wait(3000);
  assert.equal(reset.textContent, '重設統計');
  assert.equal(browser.store.stats.total, 12);
});

test('看到確認後再按一次才清掉統計', async (t) => {
  const { browser, $, reset } = await openPopup(t);
  userClick(reset);
  await browser.wait(1000);
  userClick(reset);
  await browser.wait(100);
  assert.equal(browser.store.stats, undefined);
  assert.equal($('total').textContent, '0');
});

test('連點兩下「重設統計」不會清掉統計，還是要再按一次確認', async (t) => {
  const { browser, reset } = await openPopup(t);
  userClick(reset, 1);
  userClick(reset, 2);
  await browser.wait(100);
  assert.deepEqual(browser.store.stats, STATS);
  assert.equal(reset.textContent, '再按一次確認');
});

test('在「重設統計」上按住 Enter 不會清掉統計', async (t) => {
  const { browser, reset } = await openPopup(t);
  pressEnter(reset);
  for (let i = 0; i < 10; i++) pressEnter(reset, { repeat: true });
  await browser.wait(100);
  assert.deepEqual(browser.store.stats, STATS);
});

test('按住 Tab 移動焦點時，不會停在「重設統計」上', async (t) => {
  const { reset } = await openPopup(t);
  assert.equal(reset.dispatch('keydown', { key: 'Tab', repeat: true }).defaultPrevented, false);
});

test('用鍵盤按兩次 Enter 可以清掉統計', async (t) => {
  const { browser, reset } = await openPopup(t);
  pressEnter(reset);
  await browser.wait(500);
  pressEnter(reset);
  await browser.wait(100);
  assert.equal(browser.store.stats, undefined);
});

test('看過的台全部列出來，次數多的在前面', async (t) => {
  const channels = Object.fromEntries(Array.from({ length: 20 }, (_, i) => ['streamer_' + i, i + 1]));
  const browser = createBrowser(t, { store: { stats: { ...STATS, channels } } });
  const { $ } = await browser.openPage('src/popup/popup.html');
  const rows = $('channels').children.map((li) => li.children.map((el) => el.textContent));
  assert.equal(rows.length, 20);
  assert.deepEqual(rows[0], ['streamer_19', '20 次']);
  assert.deepEqual(rows[19], ['streamer_0', '1 次']);
});

for (const onTwitch of [true, false]) {
  test('「目前分頁」沒有變化時不重寫，報讀軟體才不會一直唸：' + (onTwitch ? '在實況台' : '不在 Twitch'), async (t) => {
    const browser = createBrowser(t);
    if (onTwitch) await browser.openTwitch('/streamer_a');
    const { document } = await browser.openPage('src/popup/popup.html');
    let writes = 0;
    new document.MutationObserver(() => writes++).observe(document.querySelector('.tab'), { childList: true, subtree: true });
    await browser.wait(6000);
    assert.equal(writes, 0);
  });
}

const STAYS = [
  [59, 'zh_TW', '約 59 分鐘'],
  [60, 'zh_TW', '1 小時'],
  [187, 'zh_TW', '3 小時 7 分鐘'],
  [61, 'en', '1 hour 1 minute'],
  [187, 'pl', '3 godziny 7 minut'],
];
for (const [minutes, locale, expected] of STAYS) {
  test('在同一台待了 ' + minutes + ' 分鐘，' + locale + ' 顯示「' + expected + '」', async (t) => {
    const browser = createBrowser(t, { locale });
    await browser.openTwitch('/streamer_a');
    await browser.wait(minutes * 60 * 1000, 60 * 1000);
    const { $ } = await browser.openPage('src/popup/popup.html');
    // 有些語言的數字和單位中間是不換行空格，看起來一樣
    assert.equal($('tab-time').textContent.replace(/\s/g, ' '), expected);
  });
}
