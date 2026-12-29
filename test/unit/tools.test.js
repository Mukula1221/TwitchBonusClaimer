// 發版前檢查用的工具（tools/lib/）：切 JavaScript、找沒翻到的中文、擋全域名稱、寫 zip。
const test = require('node:test');
const assert = require('node:assert/strict');
const { scanJs } = require('../../tools/lib/js-scan');
const { untranslatedInJs } = require('../../tools/lib/i18n-check');
const { checkGlobals } = require('../../tools/lib/globals-check');
const { createZip } = require('../../tools/lib/zip');

const CASES = [
  ['單行註解', "a(); // it's 註解\nb();", [['comment', "// it's 註解"]]],
  ['多行註解', 'a(); /* `不是字串` */ b();', [['comment', '/* `不是字串` */']]],
  ['沒有關起來的註解切到檔案結尾', 'a(); /* 忘了關', [['comment', '/* 忘了關']]],
  ['跳脫的引號不是結尾', "say('it\\'s ok');", [['string', "it\\'s ok"]]],
  ['樣板字串在 ${} 斷開，裡面照一般程式切', "`前 ${ok ? 'a' : {}} 後`", [['template', '前 '], ['string', 'a'], ['template', ' 後']]],
  ['樣板字串裡還有樣板字串', '`${`內`}外`', [['template', ''], ['template', '內'], ['template', '外']]],
  ['正規表示式裡的引號不是字串', "x.replace(/['\"/]+/g, '')", [['regex', '[\'"/]+'], ['string', '']]],
  ['除號不是正規表示式', "const a = (b) / 2; const c = '/';", [['string', '/']]],
  ['return 後面的 / 是正規表示式', 'return /a b/.test(c)', [['regex', 'a b']]],
];
for (const [name, src, expected] of CASES) {
  test('切 JavaScript：' + name, () => {
    assert.deepEqual(scanJs(src).map(({ type, start, end }) => [type, src.slice(start, end)]), expected);
  });
}

test('找得到字串裡沒翻到的中文，註解、正規表示式和標了 i18n-ignore 的不算', () => {
  const src = ["// 註解", "a('好');", "b('好'); // i18n-ignore", 'c(/好/);', 'd(`${x} 好`);'].join('\n');
  assert.deepEqual(untranslatedInJs('x.js', src), ['x.js:2 還有沒翻到的中文：好', 'x.js:5 還有沒翻到的中文： 好']);
});

test('擋最外層定義的名稱和掛到全域的東西，只放過 TBC', () => {
  const src = ["'use strict';", '(() => { const ok = 1; globalThis.TBC = {}; })();', 'const bad = 1;', '(() => { window.leak = 1; })();'].join('\n');
  assert.deepEqual(checkGlobals('x.js', src), ['x.js:3 最外層不能用 const 定義名稱，請包進閉包', 'x.js:4 不能把 leak 掛到全域，請放進 TBC']);
});

test('zip 裡記的 CRC32 是對的，解壓縮時才不會說檔案壞掉', () => {
  const zip = createZip([{ name: 'a.txt', data: Buffer.from('hello') }], new Date('2026-12-11T12:00:00'));
  assert.equal(zip.readUInt32LE(14).toString(16), '3610a686');
});
