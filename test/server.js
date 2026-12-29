// 開發用的靜態檔案伺服器，只為了在瀏覽器裡開測試頁。正式使用不需要。
// 沒有副檔名的路徑（例如 /teststreamer）都回傳 harness.html，讓網址看起來像實況台。
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.json': 'application/json',
};

http
  .createServer((req, res) => {
    let url;
    try {
      url = decodeURIComponent(req.url.split('?')[0]);
    } catch {
      // 網址裡有解不開的 %，例如 /%
      res.writeHead(400);
      return res.end('bad url');
    }
    let file = path.normalize(path.join(root, url));
    if (!file.startsWith(root + path.sep)) {
      res.writeHead(403);
      return res.end();
    }
    if (!path.extname(file)) file = path.join(__dirname, 'harness.html');
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404);
        return res.end('not found');
      }
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(data);
    });
  })
  .listen(8766, '127.0.0.1', () => console.log('test page: http://127.0.0.1:8766/teststreamer'));
