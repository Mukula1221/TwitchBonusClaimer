// 擴充功能的程式不定義全域的變數和函式：每個檔包在自己的閉包裡，要給別的檔用的放進全域的 TBC。
// 這裡把字串、註解、正規表示式遮掉，只看最外層（不在任何括號裡）的程式碼。
'use strict';
const { scanJs } = require('./js-scan');

// 回傳遮掉之後的程式碼，長度和換行位置都跟原本一樣，才對得回行號
function maskCode(src) {
  const out = src.split('');
  for (const { start, end } of scanJs(src)) for (let k = start; k < end; k++) if (out[k] !== '\n') out[k] = ' ';
  return out.join('');
}

// 最外層出現 const、let、var、function、class 就是定義了全域的名稱。
// 也擋 window.xxx = 、globalThis.xxx = 、self.xxx = 這種直接掛到全域物件上的寫法，只放過 globalThis.TBC。
function checkGlobals(file, src) {
  const masked = maskCode(src);
  const problems = [];
  const lineOf = (i) => masked.slice(0, i).split('\n').length;
  let depth = 0;
  for (let i = 0; i < masked.length; i++) {
    const c = masked[i];
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if (depth === 0 && /[a-z]/.test(c) && !/[\w$.]/.test(masked[i - 1] || '')) {
      const word = masked.slice(i).match(/^[\w$]+/)[0];
      if (/^(const|let|var|function|class|async)$/.test(word)) problems.push(file + ':' + lineOf(i) + ' 最外層不能用 ' + word + ' 定義名稱，請包進閉包');
      i += word.length - 1;
    }
  }
  for (const m of masked.matchAll(/\b(window|globalThis|self)\.([\w$]+)\s*(\?\?=|=(?!=))/g)) {
    if (m[2] === 'TBC') continue;
    problems.push(file + ':' + lineOf(m.index) + ' 不能把 ' + m[2] + ' 掛到全域，請放進 TBC');
  }
  return problems;
}

module.exports = { maskCode, checkGlobals };
