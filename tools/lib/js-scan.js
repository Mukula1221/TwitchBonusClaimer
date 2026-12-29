// 把 JavaScript 切出註解、字串、樣板字串、正規表示式，globals-check.js 和 i18n-check.js 共用。
// 不是完整的解析器，只做到這兩個檢查夠用。

// 前面是這些字或符號時，/ 是正規表示式的開頭，不是除號
const REGEX_AFTER_WORD = /^(return|typeof|case|do|else|in|of|new|delete|void|throw|yield|await)$/;
const REGEX_AFTER_SIGN = '(,=:[!&|?{};+-*%<>~^';

// 回傳 [{ type, start, end }]，照出現順序，type 是 comment、string、template、regex。
// start 到 end 是內容：註解包含 // 和 /* */，其他的不含前後的引號和斜線。
// 樣板字串遇到 ${} 會斷成好幾段，${} 裡面照一般的程式切。
function scanJs(src) {
  const tokens = [];
  const templates = []; // 還沒結束的樣板字串，記著 ${ 之後又開了幾層大括號
  let sign = '';
  let word = '';
  let i = 0;

  // 從 from 找到第一個符合的位置，反斜線後面那個字不看。找不到就是檔案結尾
  const find = (from, matches) => {
    let k = from;
    while (k < src.length && !matches(k)) k += src[k] === '\\' ? 2 : 1;
    return Math.min(k, src.length);
  };
  const add = (type, start, end) => tokens.push({ type, start, end });
  const wentPast = (next, lastSign) => {
    i = next;
    sign = lastSign;
    word = '';
  };

  while (i < src.length) {
    const c = src[i];
    if (src.startsWith('//', i) || src.startsWith('/*', i)) {
      const close = c + src[i + 1] === '//' ? src.indexOf('\n', i) : src.indexOf('*/', i + 2) + 2;
      const end = close < i + 2 ? src.length : close;
      add('comment', i, end);
      i = end;
    } else if (c === "'" || c === '"') {
      const end = find(i + 1, (k) => src[k] === c);
      add('string', i + 1, end);
      wentPast(end + 1, c);
    } else if (c === '`' || (c === '}' && templates.at(-1) === 0)) {
      if (c === '}') templates.pop();
      const end = find(i + 1, (k) => src[k] === '`' || src.startsWith('${', k));
      add('template', i + 1, end);
      if (src[end] === '$') {
        templates.push(0);
        wentPast(end + 2, '{');
      } else wentPast(end + 1, '`');
    } else if (c === '/' && (!sign || REGEX_AFTER_SIGN.includes(sign) || REGEX_AFTER_WORD.test(word))) {
      let inClass = false;
      const end = find(i + 1, (k) => {
        if (src[k] === '[') inClass = true;
        else if (src[k] === ']') inClass = false;
        return src[k] === '\n' || (src[k] === '/' && !inClass);
      });
      add('regex', i + 1, end);
      wentPast(end + 1, '/');
      while (/^[a-z]$/.test(src[i])) i++;
    } else if (/[\w$]/.test(c)) {
      word = src.slice(i).match(/^[\w$]+/)[0];
      sign = 'a';
      i += word.length;
    } else {
      if (templates.length && c === '{') templates[templates.length - 1]++;
      if (templates.length && c === '}') templates[templates.length - 1]--;
      if (/\s/.test(c)) i++;
      else wentPast(i + 1, c);
    }
  }
  return tokens;
}

module.exports = { scanJs };
