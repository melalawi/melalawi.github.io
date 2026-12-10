import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maps, progress } from './fixtures.mjs';

const UNESCAPE = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
const unescapeHtml = (s) => s.replace(/&(?:amp|lt|gt|quot|#39);/g, (m) => UNESCAPE[m]);

class FakeElement {
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase();
    this.ownerDocument = doc;
    this.parentElement = null;
    this.children = [];
    this.attrs = new Map();
    this.listeners = new Map();
    this.style = {};
    this.hidden = false;
    this.disabled = false;
    this.open = false;
    this.tabIndex = -1;
    this._text = '';
    this.scrollIntoViewCalls = 0;
    this.classList = {
      add: (...names) => {
        const set = new Set((this.attrs.get('class') || '').split(/\s+/).filter(Boolean));
        for (const n of names) set.add(n);
        this.attrs.set('class', [...set].join(' '));
      },
      remove: (...names) => {
        const set = new Set((this.attrs.get('class') || '').split(/\s+/).filter(Boolean));
        for (const n of names) set.delete(n);
        this.attrs.set('class', [...set].join(' '));
      },
      contains: (name) => (this.attrs.get('class') || '').split(/\s+/).includes(name),
    };
    this.dataset = new Proxy({}, {
      get: (_, prop) => this.attrs.get(`data-${String(prop).replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`),
      set: (_, prop, val) => {
        this.attrs.set(`data-${String(prop).replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, String(val));
        return true;
      },
      deleteProperty: (_, prop) => {
        this.attrs.delete(`data-${String(prop).replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`);
        return true;
      },
    });
  }

  get id() { return this.attrs.get('id') || ''; }
  set id(v) { this.attrs.set('id', String(v)); }
  get href() { return this.attrs.get('href') || ''; }
  set href(v) { this.attrs.set('href', String(v)); }
  get firstElementChild() { return this.children[0] || null; }

  get textContent() {
    return this.children.length ? this.children.map((c) => c.textContent).join('') : this._text;
  }
  set textContent(v) {
    this.children = [];
    this._text = String(v);
  }

  set innerHTML(html) {
    this.children = [];
    this._text = '';
    parseInto(this, String(html), this.ownerDocument);
  }

  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  setAttribute(name, value) {
    const val = String(value);
    this.attrs.set(name, val);
    if (name === 'hidden') this.hidden = true;
    if (name === 'style') {
      for (const part of val.split(';')) {
        const [k, v] = part.split(':');
        if (k && v) this.style[k.trim()] = v.trim();
      }
    }
  }

  append(...nodes) {
    for (const node of nodes) {
      node.parentElement = this;
      this.children.push(node);
    }
  }

  replaceChildren(...nodes) {
    this.children = [];
    this._text = '';
    this.append(...nodes);
  }

  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }

  dispatchEvent(event) {
    const ev = { bubbles: true, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...event, target: this };
    let node = this;
    while (node) {
      for (const fn of node.listeners.get(ev.type) || []) fn(ev);
      if (!ev.bubbles) break;
      node = node.parentElement;
    }
    return !ev.defaultPrevented;
  }

  matches(selector) {
    return selector.split(',').some((part) => matchChain(this, part.trim()));
  }

  closest(selector) {
    let node = this;
    while (node) {
      if (node.matches(selector)) return node;
      node = node.parentElement;
    }
    return null;
  }

  querySelectorAll(selector) {
    const out = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (child.matches(selector)) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }

  showModal() {
    this.open = true;
  }

  close() {
    this.open = false;
    this.dispatchEvent({ type: 'close', bubbles: false });
  }

  focus() {
    const prev = this.ownerDocument.activeElement;
    if (prev && prev !== this) prev.dispatchEvent({ type: 'blur', bubbles: false });
    this.ownerDocument.activeElement = this;
    this.dispatchEvent({ type: 'focus', bubbles: false });
  }

  blur() {
    if (this.ownerDocument.activeElement === this) this.ownerDocument.activeElement = null;
    this.dispatchEvent({ type: 'blur', bubbles: false });
  }

  scrollIntoView() {
    this.scrollIntoViewCalls += 1;
  }

  getBoundingClientRect() {
    if (this.classList.contains('map')) {
      const count = this.querySelectorAll('.row').length;
      return { left: 0, top: 0, right: 1000, bottom: count * 10, width: 1000, height: count * 10 };
    }
    const row = this.closest('.row');
    if (row) {
      const map = row.closest('.map');
      const index = map ? map.querySelectorAll('.row').indexOf(row) : 0;
      const top = index * 10;
      if (this === row) return { left: 0, top, right: 1000, bottom: top + 10, width: 1000, height: 10 };
      if (this.classList.contains('track')) return { left: 60, top, right: 1000, bottom: top + 10, width: 940, height: 10 };
      if (this.tagName === 'I' && this.attrs.has('data-f')) {
        const leftPct = parseFloat(this.style.left || '0');
        const widthPct = parseFloat(this.style.width || '0');
        const left = 60 + (940 * leftPct) / 100;
        const width = (940 * widthPct) / 100;
        return { left, top, right: left + width, bottom: top + 10, width, height: 10 };
      }
    }
    return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  }
}

function matchSimple(el, sel) {
  if (sel === ':focus-visible') return el.ownerDocument.activeElement === el;
  const rest = sel.replace(/:[a-z-]+/g, '');
  let m;
  const tag = /^([a-z0-9]+)/i.exec(rest);
  if (tag && el.tagName !== tag[1].toUpperCase()) return false;
  for (m of rest.matchAll(/#([a-z0-9_-]+)/gi)) {
    if (el.id !== m[1]) return false;
  }
  for (m of rest.matchAll(/\.([a-z0-9_-]+)/gi)) {
    if (!el.classList.contains(m[1])) return false;
  }
  for (m of rest.matchAll(/\[([a-z0-9_-]+)(?:="([^"]*)")?\]/gi)) {
    if (m[2] === undefined) {
      if (!el.attrs.has(m[1])) return false;
    } else if (el.attrs.get(m[1]) !== m[2]) {
      return false;
    }
  }
  return true;
}

function matchChain(el, sel) {
  const parts = sel.split(/\s+/);
  if (!matchSimple(el, parts[parts.length - 1])) return false;
  let cur = el.parentElement;
  for (let i = parts.length - 2; i >= 0; i -= 1) {
    while (cur && !matchSimple(cur, parts[i])) cur = cur.parentElement;
    if (!cur) return false;
    cur = cur.parentElement;
  }
  return true;
}

function parseInto(root, html, doc) {
  const stack = [root];
  const token = /<(\/?)([a-z0-9]+)([^>]*)>|([^<]+)/gi;
  for (const m of html.matchAll(token)) {
    const top = stack[stack.length - 1];
    if (m[4] !== undefined) {
      if (!top.children.length) top._text += unescapeHtml(m[4]);
      continue;
    }
    const [, closing, tag, rawAttrs] = m;
    if (closing) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const el = new FakeElement(tag, doc);
    for (const a of rawAttrs.matchAll(/([a-z0-9_-]+)(?:="([^"]*)")?/gi)) {
      el.setAttribute(a[1], a[2] !== undefined ? unescapeHtml(a[2]) : '');
    }
    top.append(el);
    if (!rawAttrs.trim().endsWith('/') && !['br', 'hr', 'img', 'input'].includes(tag.toLowerCase())) {
      stack.push(el);
    }
  }
}

function createDom() {
  const doc = {
    activeElement: null,
    createElement(tag) { return new FakeElement(tag, doc); },
    getElementById(id) { return root.querySelector(`#${id}`); },
    querySelectorAll(sel) { return root.querySelectorAll(sel); },
    querySelector(sel) { return root.querySelector(sel); },
  };
  const root = new FakeElement('body', doc);
  root.innerHTML = `<section class="rom" data-repo="Org/game-one" data-version="us" data-versions="us eu">
<h2 id="nus-nxxe-1"><a href="https://wiki.test/Game_One">NUS-NXXE-1</a></h2>
<div class="tabs-slot"></div>
<div class="panel">
<div class="numbers"><p class="status">loading…</p></div>
<figure class="figure" data-map><p class="status">loading…</p></figure>
</div>
</section>
<dialog class="modal" id="fn" aria-labelledby="fn-title">
<div class="modal-head"><h2 id="fn-title"></h2><form method="dialog"><button class="close" type="submit" aria-label="close">close</button></form></div>
<dl class="spec"></dl>
<div class="fn-body"></div>
<p class="modal-actions"><button type="button" class="step" data-step="-1" aria-label="previous function">prev</button><button type="button" class="step" data-step="1" aria-label="next function">next</button><a class="fn-source" target="_blank" rel="noopener">source</a></p>
</dialog>
<dialog class="modal" id="rom-part" aria-labelledby="rom-part-title">
<div class="modal-head"><h2 id="rom-part-title"></h2></div>
<dl class="spec"></dl>
</dialog>`;
  return { doc, root };
}

function findByAccessibleName(root, role, name) {
  return root.querySelectorAll('[role]').find((el) => el.getAttribute('role') === role && el.getAttribute('aria-label') === name) || null;
}

function readFacts(dialog) {
  return dialog.querySelectorAll('dl div').map((div) => [div.querySelector('dt').textContent, div.querySelector('dd').textContent]);
}

async function bootMap() {
  const { doc } = createDom();
  const cSource = '/* 1 */\n/* 2 */\nvoid func_80000400(void) {\n  return;\n}\n';
  globalThis.document = doc;
  globalThis.window = { addEventListener() {} };
  globalThis.location = { hash: '' };
  globalThis.CSS = { escape: (s) => s };
  globalThis.fetch = async (url) => {
    if (url.endsWith('/progress.json')) return { ok: true, status: 200, text: async () => JSON.stringify(progress) };
    if (url.endsWith('/docs/map-us.json')) return { ok: true, status: 200, text: async () => JSON.stringify(maps.us) };
    if (url.endsWith('/src/a.c')) return { ok: true, status: 200, text: async () => cSource };
    return { ok: false, status: 404, text: async () => '' };
  };
  await import('../assets/js/map.js');
  const section = doc.querySelector('section.rom');
  for (let i = 0; i < 20 && section.dataset.drawn !== 'us'; i += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.equal(section.dataset.drawn, 'us');
  return { doc, section, map: section.querySelector('.map'), dialog: doc.getElementById('fn') };
}

test('function cells have accessible role and name, and clicking a cell by name opens its dialog', async () => {
  const { map, dialog } = await bootMap();

  for (const name of ['func_80000400', 'step', 'func_80000900']) {
    const cell = findByAccessibleName(map, 'button', name);
    assert.ok(cell, `expected button cell with accessible name ${name}`);
  }

  const target = findByAccessibleName(map, 'button', 'func_80000400');
  const rect = target.getBoundingClientRect();
  target.dispatchEvent({ type: 'pointerdown', clientX: rect.left + rect.width / 2, clientY: rect.top + 5 });
  map.focus();
  target.dispatchEvent({ type: 'click', clientX: rect.left + rect.width / 2, clientY: rect.top + 5 });
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(dialog.open, true);
  assert.equal(dialog.querySelector('h2').textContent, 'func_80000400');
  assert.deepEqual(readFacts(dialog), [
    ['file', 'src/a.c'],
    ['match', '100 %'],
    ['size', '256 B'],
    ['rom offset', '0x001000'],
  ]);
  const link = dialog.querySelector('.fn-source');
  assert.equal(link.hidden, false);
  assert.equal(link.href, 'https://github.com/Org/game-one/blob/main/src/a.c#L3');

  dialog.close();
  map.blur();

  // Pointer click on a row track next to a thin cell picks the nearest cell in that row without jumping to order[0].
  const firstCell = findByAccessibleName(map, 'button', 'func_80000400');
  firstCell.scrollIntoViewCalls = 0;
  const thirdRow = map.querySelectorAll('.row')[2];
  const track = thirdRow.querySelector('.track');
  const thin = thirdRow.querySelector('i[data-f]');
  const thinRect = thin.getBoundingClientRect();
  track.dispatchEvent({ type: 'pointerdown', clientX: thinRect.right + 2, clientY: thinRect.top + 5 });
  map.focus();
  track.dispatchEvent({ type: 'click', clientX: thinRect.right + 2, clientY: thinRect.top + 5 });

  assert.equal(firstCell.scrollIntoViewCalls, 0);
  assert.equal(dialog.open, true);
  assert.equal(dialog.querySelector('h2').textContent, 'func_80000900');
  assert.deepEqual(readFacts(dialog), [
    ['file', 'asm'],
    ['match', '0 %'],
    ['size', '64 B'],
    ['rom offset', '0x00C040'],
  ]);
  assert.equal(dialog.querySelector('.fn-source').hidden, true);

  dialog.close();
  map.blur();

  // Keyboard navigation still opens the first function dialog on focus + Enter.
  map.focus();
  map.dispatchEvent({ type: 'keydown', key: 'Enter' });
  assert.equal(dialog.open, true);
  assert.equal(dialog.querySelector('h2').textContent, 'func_80000400');
});
