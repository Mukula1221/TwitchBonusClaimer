// 設定頁（src/options/options.js）的「檢查新版」：各種結果顯示什麼、怎麼更新、鍵盤和報讀。
const test = require('node:test');
const assert = require('node:assert/strict');
const { createBrowser, settle } = require('./fake-browser');
const { userClick, pressEnter } = require('./fake-dom');

const reply = (status, body) => async () => ({ status, ok: status === 200, json: async () => body });
const NEWER = reply(200, { tag_name: 'v99.0.0', assets: [] });

async function openOptions(t, options) {
  const browser = createBrowser(t, options);
  return { browser, ...(await browser.openPage('src/options/options.html')) };
}

test('GitHub 版有新版時，說照步驟載入、統計會留著', async (t) => {
  const { $ } = await openOptions(t, { fetch: NEWER });
  userClick($('updateCheckNow'));
  await settle();
  assert.equal($('updateGet').hidden, false);
  assert.match($('updateSteps').textContent, /統計會留著/);
});

// 開發版跟 GitHub 版是兩個不同的擴充功能，照 GitHub 版的步驟載入會變成兩個一起跑
test('開發版有新版時，說統計不會帶過去', async (t) => {
  const { $ } = await openOptions(t, { id: 'abcdefghijklmnopabcdefghijklmnop', fetch: NEWER });
  assert.equal($('updateChannel').textContent, '開發版');
  userClick($('updateCheckNow'));
  await settle();
  assert.equal($('updateGet').hidden, false);
  assert.doesNotMatch($('updateSteps').textContent, /會留著/);
  assert.match($('updateSteps').textContent, /統計不會帶過去/);
});

// 帶了擴充功能 ID 的話，Edge 會打開詳細資料頁，那一頁沒有「載入解壓縮」
test('「打開擴充功能管理頁」打開的是列出全部擴充功能的那一頁', async (t) => {
  const { browser, $ } = await openOptions(t, { fetch: NEWER });
  userClick($('updateCheckNow'));
  await settle();
  userClick($('updateExtensions'));
  assert.deepEqual(browser.opened, ['chrome://extensions/']);
});

test('GitHub 上沒有發布的版本時說找不到，不說已經是最新版', async (t) => {
  const { $ } = await openOptions(t, { fetch: reply(404, { message: 'Not Found' }) });
  userClick($('updateCheckNow'));
  await settle();
  assert.equal($('updateState').textContent, 'GitHub 上找不到已發布的版本。');
  assert.equal($('updateState').className, 'failed');
});

test('已經知道有新版時檢查失敗，兩件事都看得到，之後問到了就不再說失敗', async (t) => {
  const { browser, $ } = await openOptions(t, { fetch: NEWER });
  const check = async () => {
    userClick($('updateCheckNow'));
    await settle();
    return $('updateBox').textContent;
  };
  await check();
  browser.github(async () => {
    throw new TypeError('Failed to fetch');
  });
  const failed = await check();
  assert.match(failed, /有新版 99\.0\.0/);
  assert.match(failed, /連不上 GitHub，請確認網路。/);
  browser.github(NEWER);
  assert.doesNotMatch(await check(), /連不上/);
});

test('用鍵盤按「立即檢查」，焦點留在按鈕上，檢查中再按不會多問', async (t) => {
  const slow = () => new Promise((resolve) => setTimeout(() => resolve({ status: 200, ok: true, json: async () => ({ tag_name: 'v1.0.0', assets: [] }) }), 1000));
  const { browser, document, $ } = await openOptions(t, { fetch: slow });
  $('updateCheckNow').focus();
  pressEnter($('updateCheckNow'));
  await browser.wait(500);
  assert.equal(document.activeElement.id, 'updateCheckNow');
  pressEnter($('updateCheckNow'));
  await browser.wait(1000);
  assert.equal(document.activeElement.id, 'updateCheckNow');
  assert.equal(browser.asked, 1);
});

test('報讀軟體聽得到檢查的過程和結果，每一句只說一次', async (t) => {
  const { browser, document, $ } = await openOptions(t);
  const region = $('updateState').closest('[role="status"]');
  assert.ok(region, '檢查結果沒有放在會報讀的區塊裡');
  const said = [];
  new document.MutationObserver(() => said.push(region.textContent)).observe(region, { childList: true, subtree: true });
  userClick($('updateCheckNow'));
  await browser.wait(500);
  assert.deepEqual(said, ['檢查中…', '已經是最新版']);
});
