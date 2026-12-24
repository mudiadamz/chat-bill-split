// What the page, the text and the phone's memory do with money that was sent.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readNotes } from "../src/read-notes.js";
import { addTick, createNotes, loadNotes, removeTick, saveNotes } from "../src/saved-notes.js";
import { groupText, roundingText, summarize } from "../src/summary.js";

const NOTE = "Andi: ayam 100rb\nDodi\nRina";
const summaryOf = (notes) => summarize(readNotes(notes.text, notes), notes);
const start = (more) => ({ ...createNotes(), text: NOTE, ...more });
const tickFirst = (notes) => ({ ...notes, sent: addTick(notes.sent, summaryOf(notes).transfers[0], readNotes(notes.text, notes).payments) });
const rowsOf = (list) => list.map(({ from, to, amount }) => `${from} > ${to} ${amount}`);

test("tick, undo", () => {
  const notes = start();
  const ticked = tickFirst(notes);
  assert.deepEqual(rowsOf(summaryOf(ticked).transfers), ["Rina > Andi 33333"]);
  assert.deepEqual(rowsOf(summaryOf(ticked).sent), ["Dodi > Andi 33333"]);
  assert.equal(summaryOf(ticked).total, 100000);
  assert.equal(ticked.sent.length, 1);
  assert.deepEqual(summaryOf({ ...ticked, sent: removeTick(ticked.sent, ticked.sent[0].id) }), summaryOf(notes));
});

test("ticks have their own ids, also after one was taken back", () => {
  const two = tickFirst(tickFirst(start()));
  const again = tickFirst({ ...two, sent: removeTick(two.sent, two.sent[0].id) });
  assert.equal(new Set(again.sent.map(({ id }) => id)).size, 2);
});

test("all sent", () => {
  const summary = summaryOf(tickFirst(tickFirst(start())));
  assert.deepEqual(summary.transfers, []);
  assert.equal(summary.isAllSent, true);
  assert.match(groupText(summary), /Semua sudah lunas/);
  assert.doesNotMatch(groupText(summary), /tinggal transfer/i);
  assert.equal(summaryOf(start()).isAllSent, false);
});

test("rounded, all ticked: nothing small is left, also after rounding is switched off", () => {
  const all = tickFirst(tickFirst(start({ isRounded: true })));
  assert.deepEqual(all.sent.map(({ amount, rounding }) => [amount, rounding]), [[33500, 167], [33500, 167]]);
  for (const isRounded of [true, false]) assert.deepEqual(summaryOf({ ...all, isRounded }).transfers, []);
  assert.equal(roundingText(summaryOf(all)), "Tiap transfer dibulatkan ke Rp 500 terdekat. Jadinya Andi terima Rp 334 lebih banyak.");
  assert.match(groupText(summaryOf(all)), /Dodi → Andi Rp 33\.500/);
});

test("the text: first what is still to send, then what was sent, and that only when there is some", () => {
  assert.doesNotMatch(groupText(summaryOf(start())), /Sudah ditransfer/);
  const text = groupText(summaryOf(tickFirst(start())));
  const places = ["*Rina → Andi Rp 33.333*", "Sudah ditransfer:", "Dodi → Andi Rp 33.333", "Yang bayar duluan:"].map((part) => text.indexOf(part));
  assert.ok(places.every((place) => place > 0), text);
  assert.deepEqual([...places].sort((a, b) => a - b), places);
});

test("an open question keeps the text from saying that all is settled", () => {
  const notes = tickFirst(tickFirst(start()));
  const text = groupText(summaryOf({ ...notes, text: `${NOTE}\nDodi udah tf Andi 10rb?` }));
  assert.match(text, /belum lengkap/);
  assert.doesNotMatch(text, /Semua sudah lunas/);
});

test("both in the note and ticked: the rest after the note is ticked, nothing is left", () => {
  const notes = start({ text: `${NOTE}\nDodi udah transfer Andi 20rb` });
  assert.deepEqual(rowsOf(summaryOf(notes).transfers), ["Dodi > Andi 13333", "Rina > Andi 33333"]);
  const all = tickFirst(tickFirst(notes));
  assert.deepEqual(readNotes(all.text, all).questions, []);
  assert.deepEqual(summaryOf(all).transfers, []);
  assert.equal(summaryOf(all).sent.length, 3);
});

test("the note becomes cheaper after everybody has sent: the payer owes it back", () => {
  const all = tickFirst(tickFirst(start()));
  assert.deepEqual(rowsOf(summaryOf({ ...all, text: "Andi: ayam 70rb\nDodi\nRina" }).transfers), ["Andi > Dodi 10000", "Andi > Rina 10000"]);
});

test("nothing is owed back while the note has no amount at all", () => {
  const ticked = tickFirst(start());
  const summary = summaryOf({ ...ticked, text: "Andi\nDodi\nRina" });
  assert.deepEqual(summary.transfers, []);
  assert.equal(summary.sent.length, 1);
  assert.equal(summary.isAllSent, false);
});

test("somebody who left the note: the payment is listed with its names, not counted", () => {
  const summary = summaryOf({ ...tickFirst(start()), text: "Andi: ayam 100rb\nRina" });
  assert.deepEqual(rowsOf(summary.sent), []);
  assert.deepEqual(rowsOf(summary.notCounted), ["Dodi > Andi 33333"]);
  assert.match(groupText(summary), /belum lengkap/);
});

const makeStorage = () => {
  const values = new Map();
  return { values, getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
};

test("ticks are kept and read back, also when the box was emptied by hand", () => {
  const storage = makeStorage();
  const notes = tickFirst(start({ isRounded: true }));
  saveNotes(storage, notes);
  assert.deepEqual(loadNotes(storage), notes);
  saveNotes(storage, { ...notes, text: "" });
  assert.equal(loadNotes(storage).sent.length, 1);
  saveNotes(storage, createNotes());
  assert.equal(storage.values.size, 0);
});

test("what v0.1.0 kept still loads", () => {
  const storage = makeStorage();
  const old = { text: NOTE, answers: { a: "b" }, people: ["Tono"], edits: { k: { payer: "dodi" } }, isRounded: true, hasAddress: false };
  storage.setItem("chat-bill-split", JSON.stringify(old));
  assert.deepEqual(loadNotes(storage), { ...old, sent: [] });
  assert.doesNotThrow(() => summaryOf(loadNotes(storage)));
});

test("damaged ticks are left out, the others stay", () => {
  const storage = makeStorage();
  const [good] = tickFirst(start()).sent;
  const bad = [null, 5, {}, { ...good, id: "x" }, { ...good, amount: -1 }, { ...good, amount: 1.5 }, { ...good, from: 7 }, { ...good, to: good.from }, { ...good }, { ...good, id: 9, rounding: "a", seen: null }];
  storage.setItem("chat-bill-split", JSON.stringify({ text: NOTE, sent: [good, ...bad] }));
  assert.deepEqual(loadNotes(storage).sent, [good, { ...good, id: 9, rounding: 0, seen: 0 }]);
  storage.setItem("chat-bill-split", JSON.stringify({ text: NOTE, sent: "yes" }));
  assert.deepEqual(loadNotes(storage).sent, []);
});
