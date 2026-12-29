// tools/ 底下的腳本共用：讀版本號、版本紀錄、要打包的檔案，產生 CHANGELOG.md 和 GitHub Release 的說明。
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const FILES = require('../files');

const ROOT = path.join(__dirname, '..', '..');
// 每一版改了什麼，設定頁「版本紀錄」用的瀏覽器腳本，CHANGELOG.md 也從它產生
const CHANGELOG_JS = 'src/options/changelog.js';

function readManifest() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
}

// src/ 的瀏覽器腳本在 vm 裡跑一次，回傳它放進 TBC 的東西。只能用在載入時不碰 chrome API 的檔
function loadBrowserScript(rel) {
  const sandbox = {};
  sandbox.globalThis = sandbox;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sandbox, { filename: rel });
  return sandbox.TBC;
}

const readChangelog = () => loadBrowserScript(CHANGELOG_JS).changelog;

// 作業系統和雲端硬碟自己產生的檔案，資料夾展開時跳過，不要打包進去
const JUNK = new Set(['desktop.ini', 'thumbs.db', '.ds_store']);

// tools/files.js 列的資料夾展開成檔案，路徑一律用 / 分隔
function packageFiles() {
  const walk = (rel) => {
    const full = path.join(ROOT, rel);
    if (!fs.statSync(full).isDirectory()) return [rel];
    return fs
      .readdirSync(full)
      .filter((name) => !JUNK.has(name.toLowerCase()))
      .sort()
      .flatMap((name) => walk(rel + '/' + name));
  };
  return FILES.flatMap(walk);
}

// 放上 GitHub Releases 的三個 zip。
// GitHub 版和 Firefox 版的檔名不能改：已經裝好的版本檢查新版時，照檔名找自己要下載的那個（src/shared/update.js 的 CHANNELS）。
const zipName = (version) => 'twitch-bonus-claimer-' + version + '.zip';
const firefoxZipName = (version) => 'twitch-bonus-claimer-' + version + '-firefox.zip';
const chromiumStoreZipName = (version) => 'twitch-bonus-claimer-' + version + '-chromium-store.zip';

// changelog.js 每一版的 items、notes 是 { zh_TW: [...], en: [...], ja: [...] }，notes 可以省略
const linesOf = (byLocale, locale) => (byLocale && byLocale[locale]) || [];

function renderChangelogMd(changelog) {
  const lines = [
    '# 版本紀錄',
    '',
    '這份檔案是 `node tools/changelog.js` 從 `' + CHANGELOG_JS + '` 產生的，要改請改 `' + CHANGELOG_JS + '`。',
    '',
    '版本號照[語意化版本](https://semver.org/lang/zh-TW/)：只修問題加第三碼，加功能加第二碼，舊資料或舊設定不能直接沿用時加第一碼。',
    '',
  ];
  for (const v of changelog) {
    lines.push('## ' + v.version + ' - ' + v.date, '');
    for (const item of linesOf(v.items, 'zh_TW')) lines.push('- ' + item);
    const notes = linesOf(v.notes, 'zh_TW');
    if (notes.length) {
      lines.push('', '### 要注意', '');
      for (const note of notes) lines.push('- ' + note);
    }
    lines.push('');
  }
  return lines.join('\n');
}

// GitHub Release 的說明三種語言都放。各語言的標題和安裝說明：
const RELEASE_TEXT = {
  zh_TW: {
    items: '這一版改了什麼',
    notes: '要注意',
    install: '安裝或更新',
    steps: (zip, firefoxZip, storeZip) => [
      'Edge、Chrome：下載下面的 `' + zip + '`，解壓縮後在擴充功能管理頁打開「開發人員模式」，按「載入解壓縮」（Chrome 叫「載入未封裝項目」）選那個資料夾。',
      '已經裝過 GitHub 版的話，照一樣的步驟載入新版，領取統計和設定會留著。',
      'Firefox：下載下面的 `' + firefoxZip + '`，在 `about:debugging#/runtime/this-firefox` 按「載入暫用附加元件」選那個 zip。關掉 Firefox 就會移除，下次要再載入。',
      '`' + storeZip + '` 是上傳到 Chrome、Edge 商店用的，自己安裝請用上面的檔案。',
    ],
    readme: ['README.md', '#安裝', '完整步驟：'],
  },
  en: {
    items: "What's new",
    notes: 'Notes',
    install: 'Install or update',
    steps: (zip, firefoxZip, storeZip) => [
      'Edge and Chrome: Download `' + zip + '` below and extract it. On the extensions page, turn on Developer mode, click "Load unpacked", and pick that folder.',
      'If you already use the GitHub version, load the new one the same way. Your stats and settings stay.',
      'Firefox: Download `' + firefoxZip + '` below, open `about:debugging#/runtime/this-firefox`, click "Load Temporary Add-on…", and choose that zip. Firefox removes it when it closes, so you have to load it again next time.',
      '`' + storeZip + '` is for uploading to the Chrome and Edge stores. To install it yourself, use the files above.',
    ],
    readme: ['docs/README.en.md', '#install', 'Full steps: '],
  },
  ja: {
    items: '変更内容',
    notes: '注意',
    install: 'インストールと更新',
    steps: (zip, firefoxZip, storeZip) => [
      'Edge、Chrome：下の `' + zip + '` をダウンロードして展開します。拡張機能ページで「デベロッパー モード」（Edge では「開発者モード」）をオンにし、「パッケージ化されていない拡張機能を読み込む」（Edge では「展開して読み込み」）でそのフォルダーを選びます。',
      'GitHub 版をすでに使っている場合も同じ手順で読み込みます。統計と設定はそのまま残ります。',
      'Firefox：下の `' + firefoxZip + '` をダウンロードし、`about:debugging#/runtime/this-firefox` で「一時的なアドオンを読み込む」を押してその zip を選びます。Firefox を閉じると削除されるため、次回また読み込む必要があります。',
      '`' + storeZip + '` は Chrome と Edge のストアにアップロードするためのものです。自分でインストールするときは上のファイルを使ってください。',
    ],
    readme: ['docs/README.ja.md', '#インストール', '詳しい手順：'],
  },
};

// repoUrl 在 GitHub Actions 裡才知道，本機跑的時候連結指向專案裡的 README
function renderReleaseNotes(entry, repoUrl) {
  const lines = [];
  for (const [locale, text] of Object.entries(RELEASE_TEXT)) {
    lines.push('## ' + text.items, '');
    for (const item of linesOf(entry.items, locale)) lines.push('- ' + item);
    const notes = linesOf(entry.notes, locale);
    if (notes.length) {
      lines.push('', '### ' + text.notes, '');
      for (const note of notes) lines.push('- ' + note);
    }
    const [file, anchor, label] = text.readme;
    // HEAD 會指到預設分支，不用管分支叫 main 還是 master
    const link = repoUrl ? repoUrl + '/blob/HEAD/' + file + anchor : file;
    lines.push('', '### ' + text.install, '', ...text.steps(zipName(entry.version), firefoxZipName(entry.version), chromiumStoreZipName(entry.version)), '', label + '[' + file + '](' + link + ')', '', '---', '');
  }
  // 每種語言後面都接一條分隔線，最後一條不用
  return lines.join('\n').replace(/\n+---\n*$/, '\n');
}

module.exports = { ROOT, CHANGELOG_JS, readManifest, loadBrowserScript, readChangelog, packageFiles, zipName, firefoxZipName, chromiumStoreZipName, renderChangelogMd, renderReleaseNotes };
