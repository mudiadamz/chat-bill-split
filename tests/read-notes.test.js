import assert from "node:assert/strict";
import { test } from "node:test";
import { readNotes } from "../src/read-notes.js";
import { kinds, names, questions, rows } from "./helpers.js";

const reads = (title, text, expected, people) => test(title, () => {
  assert.deepEqual(rows(text), expected);
  assert.deepEqual(kinds(text), []);
  if (people) assert.deepEqual(names(text), people);
});

reads("a name, a colon, several items", "Andi: ayam 180rb, arang 35rb",
  ["Andi | ayam | 180000 | all", "Andi | arang | 35000 | all"]);
reads("beli", "Budi beli minuman 90rb", ["Budi | minuman | 90000 | all"]);
reads("bayar, with a decimal comma", "Sari bayar villa 1,2jt", ["Sari | villa | 1200000 | all"]);
reads("dibayar at the end", "arang 35rb dibayar Budi", ["Budi | arang | 35000 | all"]);
reads("a name and an amount", "Andi 180rb", ["Andi |  | 180000 | all"]);
reads("a copied message, square brackets", "[24/12 10.30] Andi: aku udah beli ayam 180rb ya", ["Andi | ayam | 180000 | all"]);
reads("a copied message, dash", "24/12/26 10.30 - Andi: ayam 180rb", ["Andi | ayam | 180000 | all"]);
reads("a copied message, time first", "[10.30, 24/12/2026] Andi: ayam 180rb", ["Andi | ayam | 180000 | all"]);
reads("the text names another payer", "[24/12 10.30] Andi: Budi bayar villa 1,2jt", ["Budi | villa | 1200000 | all"], ["Budi", "Andi"]);
reads("a message over several lines", "[24/12 10.30] Andi: aku beli\nayam 180rb\narang 35rb",
  ["Andi | ayam | 180000 | all", "Andi | arang | 35000 | all"]);
reads("a heading with lines under it", "Andi:\n- ayam 180rb\n- arang 35rb\n\nBudi:\n- es 20rb",
  ["Andi | ayam | 180000 | all", "Andi | arang | 35000 | all", "Budi | es | 20000 | all"]);
reads("bare names", "Andi 180rb\nBudi\nDodi", ["Andi |  | 180000 | all"], ["Andi", "Budi", "Dodi"]);
reads("who takes part", "Yang ikut: Andi, Budi, Sari, Dodi, Rina\nAndi 100rb", ["Andi |  | 100000 | all"], ["Andi", "Budi", "Sari", "Dodi", "Rina"]);
reads("paid nothing", "Andi 100rb\nDodi belum bayar apa-apa", ["Andi |  | 100000 | all"], ["Andi", "Dodi"]);
reads("without somebody", "Andi: ayam 180rb\nBudi: minuman 90rb tanpa Rina\nRina",
  ["Andi | ayam | 180000 | all", "Budi | minuman | 90000 | Andi,Budi"]);
reads("did not join one thing", "Andi: ayam 180rb\nRina ga ikut minuman\nBudi: minuman 90rb",
  ["Andi | ayam | 180000 | all", "Budi | minuman | 90000 | Andi,Budi"]);
reads("only for some", "Sari: kopi 40rb buat Andi sama Budi", ["Sari | kopi | 40000 | Andi,Budi"], ["Sari", "Andi", "Budi"]);
reads("only for some, a list with commas", "Sari: kopi 40rb buat Andi, Budi, sama Dodi, roti 20rb",
  ["Sari | kopi | 40000 | Andi,Budi,Dodi", "Sari | roti | 20000 | all"]);
reads("several people on one line", "Andi ayam 180rb, Budi arang 35rb",
  ["Andi | ayam | 180000 | all", "Budi | arang | 35000 | all"]);
reads("no separator between items", "Andi: ayam 180rb arang 35rb", ["Andi | ayam | 180000 | all", "Andi | arang | 35000 | all"]);
reads("the amount first", "Andi 180rb buat ayam", ["Andi | ayam | 180000 | all"]);
reads("one amount for a list of things", "Andi: ayam, sayur, bumbu 250rb", ["Andi | ayam, sayur, bumbu | 250000 | all"]);

for (const [written, value] of [["180rb", 180000], ["1,2jt", 1200000], ["35.000", 35000], ["goceng", 5000], ["50k", 50000],
  ["Rp 35.000", 35000], ["180000", 180000], ["lima puluh ribu", 50000], ["1.250.000", 1250000], ["4k", 4000]]) {
  reads(`amount ${written}`, `Andi: arang ${written}`, [`Andi | arang | ${value} | all`]);
}

reads("same name, other case or title", "Kak Andi: ayam 180rb\nandi beli arang 35rb\nANDI 10rb",
  ["Andi | ayam | 180000 | all", "Andi | arang | 35000 | all", "Andi |  | 10000 | all"], ["Andi"]);

test("Rina and Rini are asked about, not merged", () => {
  const text = "Rina 50rb\nRini 20rb";
  assert.deepEqual(names(text), ["Rina", "Rini"]);
  const [question] = questions(text);
  assert.equal(question.kind, "same");
  assert.deepEqual(names(text, { answers: { [question.key]: "yes" } }), ["Rina"]);
  assert.deepEqual(kinds(text, { answers: { [question.key]: "no" } }), []);
});

test("names in one list are different people", () => {
  assert.deepEqual(kinds("Yang ikut: Rina, Rini\nRina 20rb"), []);
});

test("Pak Andi and Kak Andi may be two people", () => {
  assert.deepEqual(kinds("Pak Andi 50rb\nKak Andi 20rb"), ["same"]);
});

test("no payer is asked, and the answer counts", () => {
  const text = "Andi 100rb\nayam 180rb";
  const [question] = questions(text);
  assert.equal(question.kind, "payer");
  assert.equal(rows(text)[1], "? | ayam | 180000 | all");
  assert.equal(rows(text, { answers: { [question.key]: "Andi" } })[1], "Andi | ayam | 180000 | all");
});

for (const written of ["180", "gocap", "10-20rb", "180rban", "1.500rb", "5m", "35,000", "2 x 90rb", "2 @90rb", "50rb per orang", "1jt 200rb"]) {
  test(`asks about the amount: ${written}`, () => {
    const text = `Andi: ayam ${written}\nBudi`;
    const [question] = questions(text);
    assert.equal(question?.kind, "amount");
    assert.deepEqual(rows(text), ["Andi | ayam | ? | all"]);
  });
}

test("the answer to an amount counts", () => {
  const [question] = questions("Andi: ayam 180");
  const option = question.options.find(({ value }) => value === 180000);
  assert.ok(option);
  assert.deepEqual(rows("Andi: ayam 180", { answers: { [question.key]: 180000 } }), ["Andi | ayam | 180000 | all"]);
});

for (const line of ["Dodi utang 50rb", "Dodi belum bayar 82rb", "diskon 20rb", "kembalian 5rb",
  "Andi sama Budi bayar villa 1,2jt", "nomor 081234567890"]) {
  test(`shown as not counted: ${line}`, () => {
    const { expenses, unread, isComplete } = readNotes(`Andi 100rb\n${line}`);
    assert.equal(expenses.length, 1);
    assert.equal(unread.length, 1);
    assert.equal(unread[0].matters, true);
    assert.equal(isComplete, false);
  });
}

test("a total is not one more expense", () => {
  const { expenses, unread } = readNotes("Andi 100rb\nBudi 50rb\nTotal 150rb");
  assert.equal(expenses.length, 2);
  assert.equal(unread.length, 1);
});

test("a plan is asked about", () => {
  assert.deepEqual(kinds("Andi 100rb\nBudi nanti beli es 20rb"), ["counts"]);
});

test("chat without money is shown", () => {
  const { unread, isComplete } = readNotes("[24/12 10.30] Andi: ayam 180rb\n[24/12 10.31] Andi: makasih ya semuanya");
  assert.equal(unread.length, 1);
  assert.equal(isComplete, true);
});

test("somebody who only chats is asked about", () => {
  assert.deepEqual(kinds("[24/12 10.30] Andi: ayam 180rb\n[24/12 10.31] Dodi: mantap"), ["joins"]);
});

test("aku without a sender is asked for a name", () => {
  const text = "aku beli ayam 180rb\nBudi 20rb";
  const [question] = questions(text);
  assert.equal(question.kind, "who");
  assert.equal(rows(text, { answers: { [question.key]: "Sari" } })[0], "Sari | ayam | 180000 | all");
});

test("more people than names is asked about", () => {
  assert.deepEqual(kinds("kita berlima\nAndi 100rb\nBudi 50rb"), ["count"]);
});

test("an added person shares everything that is for all", () => {
  assert.deepEqual(names("Andi 100rb", { people: ["Tono"] }), ["Andi", "Tono"]);
});

test("a tap takes a person out, changes the payer", () => {
  const text = "Andi: ayam 180rb\nBudi\nRina";
  const { expenses: [{ key }] } = readNotes(text);
  assert.deepEqual(rows(text, { edits: { [key]: { sharers: { rina: false }, payer: "budi" } } }), ["Budi | ayam | 180000 | Andi,Budi"]);
});
