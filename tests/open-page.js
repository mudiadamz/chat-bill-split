// Runs the real src/app.js on a page that is only as real as the code needs: no layout, no drawing.
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
let visits = 0;

function fakeStorage(entries) {
  const map = new Map(Object.entries(entries));
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}

function fakeElement(page, tag, id = "", className = "") {
  const classes = new Set(className.split(" ").filter(Boolean));
  const listeners = {};
  let value = "";
  return {
    tag, id, hidden: false, textContent: "", children: [], dataset: {}, style: {}, attributes: {}, scrollHeight: 0, caret: null,
    className: "", type: "", disabled: false, open: false, href: "", onclick: null,
    get value() { return value; },
    set value(text) {
      if (text !== value) this.caret = null; // a browser may put it anywhere
      value = text;
    },
    get parentElement() { return fakeElement(page, "div"); },
    classList: {
      add: (name) => classes.add(name), remove: (name) => classes.delete(name), contains: (name) => classes.has(name),
      toggle: (name, isOn = !classes.has(name)) => (isOn ? classes.add(name) : classes.delete(name)),
    },
    matches: (selector) => classes.has(selector.slice(1)),
    addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
    fire: (type) => (listeners[type] ?? []).forEach((listener) => listener({ type })),
    listens: (type) => type in listeners,
    setAttribute(name, content) { this.attributes[name] = content; },
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
    insertBefore(node, next) { this.children.splice(next ? this.children.indexOf(next) : this.children.length, 0, node); },
    remove() {}, contains: () => false, querySelector: () => null, querySelectorAll: () => [], scrollIntoView() {},
    getBoundingClientRect: () => ({ top: 0 }),
    setSelectionRange(start, end) { this.caret = [start, end]; },
    focus() { page.activeElement = this; },
  };
}

/**
 * Open the page.
 * @param {Object<string, string>} [saved] what the browser kept
 * @param {Object<string, string>} [early] by id: what was typed before the script ran
 * @param {string} [focused] the id of the box that is being typed in
 */
export async function openPage({ saved = {}, early = {}, focused = null } = {}) {
  const page = { activeElement: null };
  const nodes = new Map([...html.matchAll(/<(\w+)\b([^>]*?)\bid="([^"]+)"([^>]*)>/g)].map(([, tag, before, id, after]) => {
    const className = `${before} ${after}`.match(/\bclass="([^"]+)"/)?.[1];
    return [id, fakeElement(page, tag, id, className)];
  }));
  const storage = fakeStorage(saved);
  for (const [id, text] of Object.entries(early)) nodes.get(id).value = text;
  if (focused) page.activeElement = nodes.get(focused);
  const wasWaiting = nodes.get("try-example").classList.contains("is-waiting");
  Object.assign(page, {
    body: fakeElement(page, "body"), visibilityState: "visible", addEventListener() {}, querySelector: () => null, querySelectorAll: () => [],
    getElementById: (id) => nodes.get(id) ?? null, createElement: (tag) => fakeElement(page, tag),
  });
  globalThis.document = page;
  globalThis.window = { localStorage: storage, addEventListener() {}, scrollTo() {} };
  globalThis.scrollTo = globalThis.scrollBy = () => {};
  globalThis.IntersectionObserver = class { observe() {} };
  await import(`../src/app.js?visit=${++visits}`); // a new address runs it again
  return { byId: (id) => nodes.get(id), body: page.body, storage, wasWaiting, focused: () => page.activeElement?.id ?? null };
}
