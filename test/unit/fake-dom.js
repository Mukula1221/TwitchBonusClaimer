// 單元測試用的假網頁，只做 src/ 的程式用得到的部分，用到沒做的選擇器會丟錯。
// 排版、捲動、真的滑鼠和鍵盤不在這裡測，要開 test/server.js 的測試頁或真的瀏覽器看。

const VOID_TAGS = new Set(['meta', 'link', 'input', 'br', 'img']);

// 認得標籤、#id、.class、[屬性]、[屬性="值"]
function matchesOne(el, selector) {
  const parts = selector.match(/^[a-z][\w-]*|#[\w-]+|\.[\w-]+|\[[^\]]+\]/gi) || [];
  if (parts.join('') !== selector) throw new Error('假網頁看不懂這個選擇器：' + selector);
  return parts.every((part) => {
    if (part[0] === '#') return el.id === part.slice(1);
    if (part[0] === '.') return el.classList.contains(part.slice(1));
    if (part[0] !== '[') return el.localName === part.toLowerCase();
    const [, name, value] = part.match(/^\[([\w-]+)(?:="([^"]*)")?\]$/);
    return el.hasAttribute(name) && (value === undefined || el.getAttribute(name) === value);
  });
}

class FakeElement {
  constructor(document, tag) {
    this.ownerDocument = document;
    this.localName = tag;
    this.tagName = tag.toUpperCase();
    this.parentNode = null;
    this.childNodes = [];
    this.attrs = new Map();
    this.listeners = new Map();
    this.style = {};
    this.value = '';
    this.checked = false;
  }

  getAttribute(name) {
    return this.attrs.has(name) ? this.attrs.get(name) : null;
  }
  hasAttribute(name) {
    return this.attrs.has(name);
  }
  setAttribute(name, value) {
    this.attrs.set(name, String(value));
    this.ownerDocument.changed(this, name);
  }
  removeAttribute(name) {
    if (this.attrs.delete(name)) this.ownerDocument.changed(this, name);
  }
  toggleAttribute(name, on) {
    if (on) this.setAttribute(name, '');
    else this.removeAttribute(name);
  }

  get id() {
    return this.getAttribute('id') || '';
  }
  get className() {
    return this.getAttribute('class') || '';
  }
  set className(value) {
    this.setAttribute('class', value);
  }
  get classList() {
    const names = () => this.className.split(/\s+/).filter(Boolean);
    const list = {
      contains: (name) => names().includes(name),
      add: (name) => list.toggle(name, true),
      remove: (name) => list.toggle(name, false),
      toggle: (name, on = !names().includes(name)) => {
        this.className = [...names().filter((n) => n !== name), ...(on ? [name] : [])].join(' ');
      },
    };
    return list;
  }
  get hidden() {
    return this.hasAttribute('hidden');
  }
  set hidden(on) {
    this.toggleAttribute('hidden', on);
  }
  get disabled() {
    return this.hasAttribute('disabled');
  }
  // 跟 Chrome 一樣：正在用的按鈕一停用，焦點就掉回 body
  set disabled(on) {
    this.toggleAttribute('disabled', on);
    if (on && this.ownerDocument.activeElement === this) this.ownerDocument.activeElement = this.ownerDocument.body;
  }
  get dataset() {
    const data = [...this.attrs].filter(([name]) => name.startsWith('data-'));
    return Object.fromEntries(data.map(([name, value]) => [name.slice(5).replace(/-(\w)/g, (m, c) => c.toUpperCase()), value]));
  }

  get children() {
    return this.childNodes.filter((node) => node instanceof FakeElement);
  }
  get textContent() {
    return this.childNodes.map((node) => (node instanceof FakeElement ? node.textContent : node.text)).join('');
  }
  set textContent(text) {
    this.replaceChildren(...(text === '' ? [] : [text]));
  }
  append(...nodes) {
    for (const node of nodes) {
      if (node instanceof FakeElement) {
        node.remove();
        node.parentNode = this;
      }
      this.childNodes.push(node instanceof FakeElement ? node : { text: String(node) });
    }
    this.ownerDocument.changed(this);
  }
  replaceChildren(...nodes) {
    for (const child of this.children) child.parentNode = null;
    this.childNodes = [];
    this.append(...nodes);
  }
  remove() {
    if (!this.parentNode) return;
    const parent = this.parentNode;
    parent.childNodes = parent.childNodes.filter((node) => node !== this);
    this.parentNode = null;
    this.ownerDocument.changed(parent);
  }

  ancestors() {
    return this.parentNode ? [this.parentNode, ...this.parentNode.ancestors()] : [];
  }
  contains(el) {
    return el === this || el.ancestors().includes(this);
  }
  get isConnected() {
    return this.ownerDocument.documentElement.contains(this);
  }
  getClientRects() {
    const shown = this.isConnected && ![this, ...this.ancestors()].some((el) => el.hidden || el.style.display === 'none');
    return shown ? [{}] : [];
  }
  matches(selector) {
    return selector.split(',').some((one) => matchesOne(this, one.trim()));
  }
  closest(selector) {
    return [this, ...this.ancestors()].find((el) => el.matches(selector)) || null;
  }
  querySelectorAll(selector) {
    return this.children.flatMap((el) => [...(el.matches(selector) ? [el] : []), ...el.querySelectorAll(selector)]);
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }

  addEventListener(type, fn) {
    this.listeners.set(type, [...(this.listeners.get(type) || []), fn]);
  }
  dispatch(type, init = {}) {
    const event = { type, detail: 0, repeat: false, target: this, currentTarget: this, defaultPrevented: false, preventDefault: () => (event.defaultPrevented = true), ...init };
    for (const fn of this.listeners.get(type) || []) fn(event);
    return event;
  }
  // 網頁程式呼叫的 click()，跟真的一樣停用時沒有作用
  click() {
    if (!this.disabled) this.dispatch('click');
  }
  focus() {
    if (!this.disabled) this.ownerDocument.activeElement = this;
  }
}

class FakeDocument {
  constructor() {
    const observers = (this.observers = new Set());
    this.MutationObserver = class {
      constructor(callback) {
        this.callback = callback;
      }
      observe(target, options) {
        Object.assign(this, { target, options });
        observers.add(this);
      }
      disconnect() {
        observers.delete(this);
      }
    };
    this.documentElement = new FakeElement(this, 'html');
    this.head = new FakeElement(this, 'head');
    this.body = new FakeElement(this, 'body');
    this.documentElement.append(this.head, this.body);
    this.activeElement = this.body;
  }
  createElement(tag) {
    return new FakeElement(this, tag);
  }
  querySelectorAll(selector) {
    return this.documentElement.querySelectorAll(selector);
  }
  querySelector(selector) {
    return this.documentElement.querySelector(selector);
  }
  getElementById(id) {
    return this.querySelector('#' + id);
  }
  // 通知 MutationObserver。沒給屬性名稱代表子元素變了。跟真的一樣，同一段程式裡改好幾次只通知一次
  changed(target, attribute) {
    for (const observer of this.observers) {
      const { attributes, attributeFilter, childList, subtree } = observer.options;
      const wanted = attribute ? (attributeFilter ? attributeFilter.includes(attribute) : attributes) : childList;
      if (!wanted || observer.queued || !(target === observer.target || (subtree && observer.target.contains(target)))) continue;
      observer.queued = true;
      queueMicrotask(() => {
        observer.queued = false;
        if (this.observers.has(observer)) observer.callback([]);
      });
    }
  }
}

// 把 src/ 的 HTML 讀成假網頁。只認得寫得很規矩的 HTML：屬性用雙引號、標籤都有關
function parseHtml(html) {
  const document = new FakeDocument();
  const known = { html: document.documentElement, head: document.head, body: document.body };
  let at = document.documentElement;
  for (const [token] of html.matchAll(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g)) {
    if (token.startsWith('<!')) continue;
    if (token.startsWith('</')) {
      at = at.parentNode || at;
      continue;
    }
    if (!token.startsWith('<')) {
      if (token.trim()) at.append(token);
      continue;
    }
    const [, tag, rest] = token.match(/^<([a-z][\w-]*)([\s\S]*)>$/i);
    const el = known[tag] || document.createElement(tag);
    for (const [, name, value = ''] of rest.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) el.setAttribute(name, value);
    el.checked = el.hasAttribute('checked');
    if (!known[tag]) at.append(el);
    if (!VOID_TAGS.has(tag)) at = el;
  }
  return document;
}

// 真人用滑鼠點：detail 是連續點的第幾下，連點兩下的第二下是 2
function userClick(el, detail = 1) {
  if (!el.disabled) el.dispatch('click', { detail });
}

// 真人按 Enter：瀏覽器先送 keydown，沒被擋下來才變成點擊。按住不放會一直送，repeat 是 true
function pressEnter(el, { repeat = false } = {}) {
  if (el.disabled) return;
  if (!el.dispatch('keydown', { key: 'Enter', repeat }).defaultPrevented) el.dispatch('click');
}

module.exports = { FakeDocument, parseHtml, userClick, pressEnter };
