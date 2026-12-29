// 安裝和更新的說明叫人按瀏覽器的哪個按鈕，名稱要跟瀏覽器畫面上的一樣，不然會找不到。
// 名稱是從 Chrome 159、Edge 159、Firefox 162 的介面查的。瀏覽器改名時，先改這張表，再照沒過的測試改說明。
const test = require('node:test');
const assert = require('node:assert/strict');
const { readText } = require('./fake-browser');
const { renderReleaseNotes } = require('../../tools/lib/project');

const LABELS = {
  zh_TW: { chrome: '載入未封裝項目', edge: '載入解壓縮', firefox: '載入暫用附加元件' },
  // 瀏覽器沒有台語介面，選台語的人看到的瀏覽器通常是繁體中文
  nan_TW: { chrome: '載入未封裝項目', edge: '載入解壓縮', firefox: '載入暫用附加元件' },
  zh_CN: { chrome: '加载未打包的扩展程序', edge: '加载解压缩的扩展', firefox: '临时加载附加组件' },
  en: { chrome: 'Load unpacked', edge: 'Load unpacked', firefox: 'Load Temporary Add-on' },
  ja: { chrome: 'パッケージ化されていない拡張機能を読み込む', edge: '展開して読み込み', firefox: '一時的なアドオンを読み込む' },
  ko: { chrome: '압축해제된 확장 프로그램 로드', edge: '압축 풀린 파일 로드', firefox: '임시 부가 기능 로드' },
  de: { chrome: 'Entpackte Erweiterung laden', edge: 'Entpackte Dateien laden', firefox: 'Temporäres Add-on laden' },
  fr: { chrome: 'Charger l’extension non empaquetée', edge: 'Charger l’extension décompressée', firefox: 'Charger un module complémentaire temporaire' },
  es: { chrome: 'Cargar descomprimida', edge: 'Cargar desempaquetado', firefox: 'Cargar complemento temporal' },
  pt_BR: { chrome: 'Carregar sem compactação', edge: 'Carregar sem pacote', firefox: 'Carregar extensão temporária' },
  it: { chrome: 'Carica estensione non pacchettizzata', edge: 'Carica decompressa', firefox: 'Carica componente aggiuntivo temporaneo' },
  ru: { chrome: 'Загрузить распакованное расширение', edge: 'Загрузить распакованное', firefox: 'Загрузить временное дополнение' },
  pl: { chrome: 'Załaduj rozpakowane', edge: 'Załaduj nierozpakowane', firefox: 'Tymczasowo wczytaj dodatek' },
  tr: { chrome: 'Paketlenmemiş öğe yükle', edge: 'Açılmışı yükle', firefox: 'Geçici eklenti yükle' },
  th: { chrome: 'โหลดส่วนขยายที่แตกไฟล์แล้ว', edge: 'โหลดและแยกออก', firefox: 'โหลดส่วนเสริมชั่วคราว' },
  vi: { chrome: 'Tải tiện ích đã giải nén', edge: 'Tải phần mở rộng đã giải nén', firefox: 'Tải tiện ích tạm thời' },
  id: { chrome: 'Muat yang belum dibuka', edge: 'Muat paket dibongkar', firefox: 'Muat Pengaya Sementara' },
};
const missing = (text, names) => names.filter((name) => !text.includes(name));

for (const [locale, { chrome, edge, firefox }] of Object.entries(LABELS)) {
  test('設定頁的更新步驟寫對瀏覽器的按鈕：' + locale, () => {
    const messages = JSON.parse(readText('_locales/' + locale + '/messages.json'));
    assert.deepEqual(missing(messages.opt_update_steps_chromium.message, [chrome, edge]), []);
    assert.deepEqual(missing(messages.opt_update_steps_firefox.message, [firefox]), []);
  });
}

const READMES = { zh_TW: 'README.md', en: 'docs/README.en.md', ja: 'docs/README.ja.md' };
for (const [locale, file] of Object.entries(READMES)) {
  test('安裝說明寫對瀏覽器的按鈕：' + file, () => {
    assert.deepEqual(missing(readText(file), Object.values(LABELS[locale])), []);
  });
}

test('GitHub Release 的說明寫對瀏覽器的按鈕', () => {
  const lines = { zh_TW: ['改了什麼'], en: ['What changed'], ja: ['変更'] };
  const notes = renderReleaseNotes({ version: '1.2.3', items: lines }, '');
  assert.deepEqual(missing(notes, Object.keys(READMES).flatMap((locale) => Object.values(LABELS[locale]))), []);
});
