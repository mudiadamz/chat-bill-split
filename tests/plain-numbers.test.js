// "bakar2", "31 Des" and "2027" are no prices. A price is never dropped unseen.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readNotes } from "../src/read-notes.js";
import { addAnswer } from "../src/saved-notes.js";
import { groupText, summarize } from "../src/summary.js";
import { kinds, paid, questions, rows } from "./helpers.js";

for (const line of ["bakar2 tahun baru", "bakar-bakar tahun baru", "apa2 wkwk", "hati2 di jalan ya", "makasih semua2nya", "bakar2an yuk", "Bakar-bakar 31 Des",
  "Tahun baru 2027", "Bakar-bakar tahun baru 2027", "Selamat tahun baru 2027 semuanya", "Bakar2 2027", "Liburan Bali 2027", "kumpul 31/12 ya", "Acara 31/12/2026",
  "1 Januari 2027", "31 Desember 2026 - 1 Januari 2027", "30-31 Des", "31-12-2026", "acara tgl 31", "tgl 31", "Tanggal 31 Des 2026", "Desember 2026", "Des '26 seru"]) {
  test(`ordinary chat: ${line}`, () => {
    for (const text of [`${line}\nAndi: ayam 100rb\nBudi`, `Andi: ayam 100rb\nBudi\n\n${line}`]) {
      const read = readNotes(text);
      assert.deepEqual(read.questions, []);
      assert.deepEqual(read.people.map(({ name }) => name), ["Andi", "Budi"]);
      assert.deepEqual(rows(text), ["Andi | ayam | 100000 | all"]);
      assert.equal(read.isComplete, true);
      assert.equal(read.unread.length, 1); // still shown, among what is not counted
      assert.doesNotMatch(groupText(summarize(read)), /belum lengkap/i);
    }
  });
}

test("ordinary chat in a copied message", () => {
  const text = "[24/12 10.30] Andi: ayam 180rb\n[24/12 10.31] Andi: hati2 di jalan ya, kumpul tgl 31\n[24/12 10.32] Andi: selamat tahun baru 2027";
  assert.deepEqual(kinds(text), []);
  assert.equal(readNotes(text).isComplete, true);
});

for (const [line, row] of [["Andi beli bensin2 50rb", "Andi | bensin2 | 50000 | all"], ["Andi beli apa2 50rb", "Andi | apa2 | 50000 | all"]]) {
  test(`keeps its money: ${line}`, () => {
    assert.deepEqual(rows(`${line}\nBudi`), [row]);
    assert.deepEqual(kinds(`${line}\nBudi`), []);
  });
}

for (const line of ["ayam 2 100rb", "Andi ayam 2 100rb", "parkir 2000", "Andi: parkir 2000", "Budi beli es 2027", "es 2027", "Mbul 2027", "Andi 2027", "Andi: 2027", "Juli 2027", "bensin2 50rb",
  "31 Des Andi beli ayam 100rb", "31/12 Andi beli ayam 100rb", "tgl 31 villa 500rb Budi", "tahun baru 2000", "1 Januari 2027 villa 500rb", "parkir tgl 31 5000",
  "es goceng2", "es 50rb2", "Andi beli kembang api tahun baru 2027", "Budi beli es 1 Januari 2027", "ayam 1/2", "es 5-10", "nomor 12"]) {
  test(`counted, asked or shown: ${line}`, () => {
    const read = readNotes(`${line}\nAndi: jagung 10rb\nBudi`);
    const isKept = read.expenses.length > 1 && (read.questions.length > 0 || read.expenses.every(({ isCounted }) => isCounted));
    assert.ok(isKept || read.unread.some(({ text, matters }) => matters && line.includes(text)) || read.questions.length > 0, JSON.stringify(read));
    if (/\d(?:00rb|0rb|000)$|rb /.test(line)) assert.ok(read.expenses.length > 1, "an amount is an expense");
  });
}

test("a date beside a payment is not a second payment", () => {
  const text = "Andi: ayam 100rb\nBudi\nBudi udah tf Andi 50rb tgl 31";
  assert.deepEqual(paid(text), ["Budi > Andi 50000"]);
  assert.deepEqual(kinds(text), []);
});

test("“Bukan harga” is the only answer a title with a year needs", () => {
  const text = "Villa Anyer 2027\nAndi: ayam 100rb\nBudi";
  const question = questions(text).find(({ kind }) => kind === "amount");
  const read = readNotes(text, { answers: { [question.key]: "skip" } });
  assert.deepEqual(read.questions, []);
  assert.equal(read.isComplete, true);
});

test("a line that was not read can be ignored, and only that line", () => {
  const text = "Andi: ayam 100rb\nBudi\nes 5-10\nBudi utang 20rb";
  const { unread } = readNotes(text);
  assert.deepEqual(unread.map(({ matters }) => matters), [true, true]);
  const answers = addAnswer({}, { key: unread[0].key, options: [] }, "yes");
  const read = readNotes(text, { answers });
  assert.deepEqual(read.unread.map(({ matters }) => matters), [false, true]);
  assert.equal(read.isComplete, false);
  assert.equal(readNotes(text, { answers: addAnswer(answers, { key: unread[1].key, options: [] }, "yes") }).isComplete, true);
});

test("a total that was ignored comes back when it is off by something else", () => {
  const text = "Total 400rb\nAndi 215rb\nBudi 90rb";
  const answers = { [readNotes(text).unread[0].key]: "yes" };
  assert.equal(readNotes(text, { answers }).isComplete, true);
  assert.equal(readNotes(`${text}\nSari 10rb`, { answers }).isComplete, false);
});
