// 文字和底色的對比夠不夠看得清楚，淺色、深色都查。標準是 WCAG AA：文字 4.5，開關這種圖形 3。
const test = require('node:test');
const assert = require('node:assert/strict');
const { readText } = require('./fake-browser');

const css = readText('src/shared/base.css');
const darkAt = css.indexOf('@media (prefers-color-scheme: dark)');
const variables = (text) => Object.fromEntries([...text.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
const light = variables(css.slice(0, darkAt));
const THEMES = { 淺色: light, 深色: { ...light, ...variables(css.slice(darkAt)) } };

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [dark, bright] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (bright + 0.05) / (dark + 0.05);
}

test('對比的算法：黑配白是 21，同色是 1', () => {
  assert.equal(contrast('#000000', '#ffffff'), 21);
  assert.equal(contrast('#777777', '#777777'), 1);
});

// [用在哪裡, 前景, 底色, 至少要多少]。變數名稱見 src/shared/base.css
const PAIRS = [
  ['一般文字', 'fg', 'bg', 4.5],
  ['卡片上的文字', 'fg', 'card', 4.5],
  ['次要文字', 'muted', 'bg', 4.5],
  ['卡片上的次要文字', 'muted', 'card', 4.5],
  ['「運作中」和「設定」', 'accent', 'bg', 4.5],
  ['新版提示、卡片上的連結', 'accent', 'card', 4.5],
  ['「下載新版」按鈕', 'accent-fg', 'accent', 4.5],
  ['「找到了」', 'ok', 'bg', 4.5],
  ['「有新版」', 'ok', 'card', 4.5],
  ['「找不到」', 'warn', 'bg', 4.5],
  ['檢查失敗的訊息', 'warn', 'card', 4.5],
  ['「再按一次確認」按鈕', 'danger-fg', 'danger', 4.5],
  ['關著的開關', 'off', 'bg', 3],
  ['開關上的圓點，關著', 'knob', 'off', 3],
  ['開關上的圓點，開著', 'knob', 'accent', 3],
];
for (const [theme, colors] of Object.entries(THEMES)) {
  for (const [where, front, back, least] of PAIRS) {
    test(theme + where + '的對比至少 ' + least, () => {
      assert.ok(colors[front] && colors[back], 'base.css 沒有 --' + front + ' 或 --' + back);
      const actual = contrast(colors[front], colors[back]);
      assert.ok(actual >= least, colors[front] + ' 配 ' + colors[back] + ' 只有 ' + actual.toFixed(2));
    });
  }
}
