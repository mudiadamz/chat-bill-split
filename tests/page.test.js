// Promises of the page that can be checked in its files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ADDRESS } from "../src/address.js";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { createNotes } from "../src/saved-notes.js";
import { openPage } from "./open-page.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const listScripts = (folder) => readdirSync(new URL(`../${folder}`, import.meta.url)).filter((name) => name.endsWith(".js")).map((name) => [`${folder}${name}`, read(`${folder}${name}`)]);
const html = read("index.html");
const own = listScripts("src/");
const scripts = [...own, ...listScripts("src/chat-receipt/")];

test("nothing is loaded from or sent to another host", () => {
  const policy = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/)[1];
  assert.equal(policy, "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src 'none'; base-uri 'none'; form-action 'none'");
  const loading = html.replace(/<link rel="canonical"[^>]*>/, ""); // names the page's own address, loads nothing
  for (const [, url] of loading.matchAll(/<(?:script|link|img|a)\b[^>]*?(?:src|href)="([^"]+)"/g)) assert.match(url, /^(?:\.\/|#)/);
  assert.doesNotMatch(read("styles.css"), /url\(\s*["']?(?:https?:)?\/\//);
  for (const [name, code] of scripts) {
    assert.doesNotMatch(code, /\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource)\b/, name);
    assert.doesNotMatch(code, /https?:\/\/(?!\\S)/, name);
  }
});

test("the page says that the notes are kept on this phone, and which button removes them", () => {
  const [, sentence] = html.match(/<p class="privacy">([^<]+)<\/p>\s*<noscript>/);
  assert.match(sentence, /tidak dikirim ke mana pun/);
  assert.match(sentence, /tersimpan di HP ini sampai kamu ketuk Kosongkan/);
  assert.match(sentence, /di iPhone bisa hilang sendiri kalau lama tidak dibuka, jadi salin sesekali/);
  assert.match(html, /<button[^>]*id="clear-all"[^>]*>Kosongkan/);
});

test("typed text never becomes HTML", () => {
  for (const [name, code] of scripts) assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(/, name);
});

test("the rules know nothing about the page", () => {
  const pageOnly = ["app.js", "question-view.js", "summary-image.js"];
  for (const [name, code] of own) {
    if (!pageOnly.some((other) => name.endsWith(other))) assert.doesNotMatch(code, /\b(?:document|window|localStorage|navigator)\b/, name);
  }
});

test("no lookbehind in regular expressions: iPhones before iOS 16.4 cannot load it", () => {
  for (const [name, code] of scripts) assert.doesNotMatch(code, /\(\?<[=!]/, name);
});

test("every element the page's code asks for is in the page", () => {
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]).concat("other-sales")); // made by the page itself
  for (const [name, code] of own) {
    for (const [, id] of code.matchAll(/byId\("([^"]+)"\)/g)) assert.ok(ids.has(id), `${name}: ${id}`);
  }
});

test("language, description and icons are there", () => {
  assert.match(html, /<html lang="id">/);
  assert.match(html, /<meta name="description" content="[^"]{40,}"/);
  const icons = [...html.matchAll(/rel="(?:icon|apple-touch-icon)"[^>]*href="\.\/([^"]+)"/g)];
  assert.equal(icons.length, 2);
  for (const [, icon] of icons) assert.ok(statSync(new URL(`../${icon}`, import.meta.url)).size > 0, icon);
});

test("a shared link shows what the page does, with a picture of the right size", () => {
  const live = "https://siapa-bayar-siapa.admuiux.com/";
  const tag = (name) => html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]+)"`))?.[1];
  assert.equal(tag("og:url"), live);
  assert.match(html, new RegExp(`<link rel="canonical" href="${live}">`));
  for (const name of ["og:title", "og:description", "og:image:alt", "twitter:title", "twitter:description"]) assert.ok(tag(name), name);
  assert.equal(tag("twitter:card"), "summary_large_image");
  assert.equal(tag("twitter:image"), tag("og:image"));
  assert.ok(tag("og:image").startsWith(live));
  const png = readFileSync(new URL(`../${tag("og:image").slice(live.length)}`, import.meta.url));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  assert.deepEqual([tag("og:image:width"), tag("og:image:height")], ["1200", "630"]);
});

test("the address is the same everywhere it is written", () => {
  for (const path of ["index.html", "README.md", "docs/demo-steps.json"]) {
    const found = [...read(path).matchAll(/[\w-]+\.(?:vercel\.app|admuiux\.com)/g)].map(([address]) => address);
    assert.ok(found.length > 0, path);
    for (const address of found) assert.equal(address, ADDRESS, path);
  }
  for (const [name, code] of own) if (!name.endsWith("address.js")) assert.doesNotMatch(code, /[\w-]+\.(?:vercel\.app|admuiux\.com)/, name);
});

test("every field has a label, every button a type", () => {
  const labelled = new Set([...html.matchAll(/<label[^>]*\bfor="([^"]+)"/g)].map((match) => match[1]));
  const wrapped = new Set([...html.matchAll(/<label[^>]*><input[^>]*\bid="([^"]+)"/g)].map((match) => match[1]));
  for (const [tag] of html.matchAll(/<(?:input|textarea)\b[^>]*>/g)) {
    assert.ok(labelled.has(tag.match(/\bid="([^"]+)"/)?.[1]) || wrapped.has(tag.match(/\bid="([^"]+)"/)?.[1]), tag);
  }
  for (const [tag] of html.matchAll(/<button\b[^>]*>/g)) assert.match(tag, /type="(?:button|submit)"/);
});

// ---- What is typed before the script runs ------------------------------------------

const NOTES_KEY = "chat-bill-split";
const keptText = (page) => JSON.parse(page.storage.getItem(NOTES_KEY)).text;
const savedText = (text) => ({ [NOTES_KEY]: JSON.stringify({ ...createNotes(), text }) });

test("early text with nothing saved stays, is saved and is counted", async () => {
  const text = "Andi: ayam 100rb\nYang ikut: Andi, Budi";
  const page = await openPage({ early: { notes: text }, focused: "notes" });
  assert.equal(page.byId("notes").value, text);
  assert.equal(keptText(page), text);
  assert.equal(page.byId("result").hidden, false);
  assert.equal(page.byId("transfers").children.length, 1);
  assert.equal(page.focused(), "notes");
  assert.deepEqual(page.byId("notes").caret, [text.length, text.length]);
  assert.equal(page.body.classList.contains("has-notes"), false); // the box stays where it is while the first note is typed
});

test("early text goes under the saved note, and a reload does not add it again", async () => {
  const both = "Andi: ayam 100rb\nBudi: es 20rb";
  const page = await openPage({ saved: savedText("Andi: ayam 100rb"), early: { notes: "Budi: es 20rb" }, focused: "notes" });
  assert.equal(page.byId("notes").value, both);
  assert.equal(keptText(page), both);
  assert.deepEqual(page.byId("notes").caret, [both.length, both.length]);
  const again = await openPage({ saved: savedText(both), early: { notes: both } });
  assert.equal(again.byId("notes").value, both);
});

test("early text equal to the saved note is not doubled", async () => {
  const saved = savedText("Andi: ayam 100rb");
  const page = await openPage({ saved, early: { notes: "Andi: ayam 100rb\n" } });
  assert.equal(page.byId("notes").value, "Andi: ayam 100rb");
  assert.equal(page.storage.getItem(NOTES_KEY), saved[NOTES_KEY]);
});

test("without early text the focus stays where it is", async () => {
  const page = await openPage({ saved: savedText("Andi: ayam 100rb") });
  assert.equal(page.focused(), null);
  assert.equal(page.byId("notes").value, "Andi: ayam 100rb");
});

test("the example is only offered once a tap on it works, and its room is kept until then", async () => {
  assert.match(read("styles.css"), /\.is-waiting \{ visibility: hidden; \}/);
  const page = await openPage();
  const example = page.byId("try-example");
  assert.equal(page.wasWaiting, true);
  assert.equal(example.classList.contains("is-waiting"), false);
  example.fire("click");
  assert.notEqual(page.byId("notes").value, "");
  assert.match(read("src/app.js"), /render\(\);[\s\S]*classList\.remove\("is-waiting"\);[^\n]*\n\}?\s*$/);
});
