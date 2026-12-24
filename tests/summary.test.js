import assert from "node:assert/strict";
import { test } from "node:test";
import { ADDRESS } from "../src/address.js";
import { readNotes } from "../src/read-notes.js";
import { createNotes, loadNotes, saveNotes } from "../src/saved-notes.js";
import { groupText, roundingText, summarize } from "../src/summary.js";

const summaryOf = (text, options) => summarize(readNotes(text), options);

test("the text says who paid what, the shares and the transfers", () => {
  const text = groupText(summaryOf("Andi: ayam 180rb\nBudi: minuman 90rb tanpa Rina\nRina"));
  for (const part of ["*Patungan kita: Rp 270.000* (3 orang)", "• Andi: ayam Rp 180.000", "• Budi: minuman Rp 90.000 (tanpa Rina)", "• Rina: Rp 60.000",
    "*Rina → Andi Rp 60.000*", "*Budi → Andi Rp 15.000*"]) assert.ok(text.includes(part), `${part}\n\n${text}`);
  assert.ok(text.endsWith(`Dihitung di ${ADDRESS}`));
});

test("the address can be left out", () => {
  assert.ok(!groupText(summaryOf("Andi 100rb\nBudi"), { hasAddress: false }).includes(ADDRESS));
});

test("nothing to transfer", () => {
  assert.match(groupText(summaryOf("Andi 50rb\nBudi 50rb")), /sudah pas/);
});

test("an open question makes the text say it is not complete", () => {
  assert.match(groupText(summaryOf("Andi 50rb\nBudi 20rb\narang 35rb")), /belum lengkap/);
});

test("rounding is explained", () => {
  const summary = summaryOf("Andi 100rb\nBudi\nRina", { isRounded: true });
  assert.equal(roundingText(summary), "Tiap transfer dibulatkan ke Rp 500 terdekat. Jadinya Andi terima Rp 334 lebih banyak.");
  assert.match(groupText(summary), /dibulatkan/);
});

test("a note is kept and read back; damaged and blocked storage give an empty one", () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
  const notes = { ...createNotes(), text: "Andi 100rb", people: ["Tono"], isRounded: true };
  assert.equal(saveNotes(storage, notes), true);
  assert.deepEqual(loadNotes(storage), notes);
  values.set("chat-bill-split", "{broken");
  assert.deepEqual(loadNotes(storage), createNotes());
  assert.deepEqual(loadNotes(null), createNotes());
  assert.equal(saveNotes(null, notes), false);
  saveNotes(storage, createNotes());
  assert.equal(values.size, 0);
});

test("a note without a single name has an empty summary", () => {
  assert.equal(summaryOf("arang 35rb").total, 0);
  assert.doesNotThrow(() => summaryOf(""));
});
