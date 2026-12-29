// Two people with one first name. They were once merged without a question, and
// everybody's share was wrong.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readNotes } from "../src/read-notes.js";
import { addAnswer, createNotes, loadNotes, saveNotes } from "../src/saved-notes.js";
import { shortenMiddle } from "../src/summary-image.js";
import { groupText, summarize } from "../src/summary.js";
import { names, questions, rows } from "./helpers.js";

const lines = (text) => text.replace(/ \/ /g, "\n");
const transfers = (text, options) => summarize(readNotes(lines(text), options)).transfers.map(({ from, to, amount }) => `${from} > ${to} ${amount}`);
const texts = (text, options) => questions(lines(text), options).map((question) => question.text);

/** Answers the first question with this label, then the next one with the next label. */
function answer(text, ...labels) {
  let answers = {};
  for (const label of labels) {
    const [question] = questions(lines(text), { answers });
    const option = question?.options.find((other) => other.label === label);
    assert.ok(option, `${text}: no “${label}” in ${question?.text} ${question?.options.map((other) => other.label)}`);
    answers = addAnswer(answers, question, option.value);
  }
  return { answers };
}

function isRight(text, people, sums, options) {
  const read = readNotes(lines(text), options);
  assert.deepEqual(read.questions.map((question) => question.text), [], text);
  assert.equal(read.isComplete, true, text);
  assert.deepEqual(read.people.map(({ name }) => name).sort(), [...people].sort(), text);
  assert.deepEqual(transfers(text, options), sums, text);
}

const TAGS = [["A", "B"], ["1", "2"], ["RT1", "RT2"], ["RT 1", "RT 2"], ["(kantor)", "(rumah)"]];
const shown = (tag) => `Budi ${{ "(kantor)": "Kantor", "(rumah)": "Rumah", "RT 1": "RT1", "RT 2": "RT2" }[tag] ?? tag}`;

for (const [one, two] of TAGS) {
  test(`Budi ${one} and Budi ${two} are two people`, () => {
    const people = [shown(one), shown(two), "Sari"];
    const forms = [
      `Budi ${one} 100rb / Budi ${two} 50rb / Sari`, `Budi ${one}: 100rb / Budi ${two}: 50rb / Sari`,
      `Budi ${one}: ayam 100rb / Budi ${two}: arang 50rb / Sari`, `Budi ${one}: / - ayam 100rb / Budi ${two}: / - arang 50rb /  / Sari`,
      `Budi ${one} beli ayam 100rb, Budi ${two} beli arang 50rb, Sari 0`, `ayam 100rb dibayar Budi ${one} / arang 50rb dibayar Budi ${two} / Sari`,
      `Yang ikut: Budi ${one}, Budi ${two}, Sari / Budi ${one} 100rb / Budi ${two} 50rb`,
      ...(/^\d$/.test(one) ? [] : [`Budi ${one} ayam 100rb / Budi ${two} arang 50rb / Sari`]),
    ];
    for (const form of forms) {
      for (const text of [form, form.toLowerCase(), form.toUpperCase()]) {
        isRight(text, people, [`Sari > ${shown(one)} 50000`]);
        assert.doesNotMatch(readNotes(lines(text)).expenses.map(({ item }) => item).join(), /\b(?:[ab12]|rt ?\d|kantor|rumah)\b/i, text);
      }
    }
    for (const text of [`Sari 90rb / Budi ${one} / Budi ${two}`, `sari 90rb / budi ${one.toLowerCase()} / budi ${two.toLowerCase()}`]) {
      isRight(text, people, [`${shown(one)} > Sari 30000`, `${shown(two)} > Sari 30000`]);
    }
  });
}

test("a number in front of a thing may be how many, so it is asked", () => {
  const text = "Budi 1 ayam 100rb / Budi 2 arang 50rb / Sari";
  assert.deepEqual(texts(text), ["Budi 1 dan Budi 2 itu orang yang beda, atau barang yang dibeli satu Budi?"]);
  isRight(text, ["Budi 1", "Budi 2", "Sari"], ["Sari > Budi 1 50000"], answer(text, "Beda orang"));
  isRight(text, ["Budi", "Sari"], ["Sari > Budi 75000"], answer(text, "Barang, Budi-nya cuma satu"));
});

test("numbers that count or cost something are no names", () => {
  for (const text of ["Budi 2 ayam 100rb / Budi arang 50rb / Sari", "Budi 2 kg ayam 100rb / Budi 3 kg telur 50rb / Sari", "Budi 1 jt / Budi 2 jt / Sari", "Budi 12 Des 100rb / Budi 13 Des 50rb / Sari"]) {
    assert.deepEqual(texts(text), [], text);
    assert.deepEqual(names(lines(text)), ["Budi", "Sari"], text);
  }
});

for (const [one, two] of [["Santoso", "Hartono"], ["santoso", "hartono"], ["lakban", "terpal"], ["(lakban)", "(terpal)"], ["kantor", "rumah"], ["Sari", "Hartono"]]) {
  test(`Budi ${one} and Budi ${two} are asked about once, and both answers are right`, () => {
    for (const text of [`Budi ${one} 100rb / Budi ${two} 50rb / Tono`, `Budi ${one}: 100rb / Budi ${two}: 50rb / Tono`, `Budi ${one} ayam 100rb / Budi ${two} arang 50rb / Tono`]) {
      const [question, ...more] = questions(lines(text));
      assert.deepEqual(more, [], text);
      assert.equal(question.kind, "names");
      assert.match(question.text, /^Budi \S+ dan Budi \S+ itu orang yang beda, atau barang yang dibeli satu Budi\?$/);
      assert.equal(readNotes(lines(text)).isComplete, false);
      const people = readNotes(lines(text), answer(text, "Beda orang"));
      assert.equal(people.isComplete, true, text);
      assert.equal(people.people.length, 3, text);
      assert.match(transfers(text, answer(text, "Beda orang")).join(), /^Tono > Budi \S+ 50000$/);
      const things = readNotes(lines(text), answer(text, "Barang, Budi-nya cuma satu"));
      if (one === "Sari") assert.equal(things.isComplete, false); // Sari is a name herself, so that is still open
      else {
        isRight(text, ["Budi", "Tono"], ["Tono > Budi 75000"], answer(text, "Barang, Budi-nya cuma satu"));
      }
    }
  });
}

test("a person and a thing in one note", () => {
  const text = "Budi Santoso 100rb / Budi lakban 50rb / Sari";
  const mixed = answer(text, "Campur, tanya satu-satu");
  assert.deepEqual(texts(text, mixed), ["“Santoso” di “Budi Santoso” itu nama orang atau barang?", "“lakban” di “Budi Lakban” itu nama orang atau barang?"]);
  const steps = ["Campur, tanya satu-satu", "Nama orang", "Barang"];
  assert.deepEqual(texts(text, answer(text, ...steps)), ["Budi Santoso dan Budi orang yang sama?"]);
  assert.deepEqual(transfers(text, answer(text, ...steps, "Ya, sama")), ["Sari > Budi Santoso 75000"]);
  assert.deepEqual(transfers(text, answer(text, ...steps, "Beda orang")), ["Sari > Budi Santoso 50000"]);
});

test("known things are never asked about", () => {
  isRight("Budi ayam 100rb / Budi arang 50rb / Sari", ["Budi", "Sari"], ["Sari > Budi 75000"]);
  isRight("Budi (ayam) 100rb / Budi (arang) 50rb / Sari", ["Budi", "Sari"], ["Sari > Budi 75000"]);
});

test("Budi and Budi S are asked about, and both answers are right", () => {
  const text = "Budi 100rb / Budi S 50rb / Sari";
  assert.deepEqual(texts(text), ["Budi dan Budi S orang yang sama?"]);
  isRight(text, ["Budi", "Sari"], ["Sari > Budi 75000"], answer(text, "Ya, sama"));
  isRight(text, ["Budi", "Budi S", "Sari"], ["Sari > Budi 50000"], answer(text, "Beda orang"));
});

test("Budi and Budi lakban: the same, somebody else, or a thing", () => {
  const text = "Budi 100rb / Budi lakban 50rb / Sari";
  assert.deepEqual(texts(text), ["Budi dan Budi Lakban orang yang sama?"]);
  isRight(text, ["Budi", "Budi Lakban", "Sari"], ["Sari > Budi 50000"], answer(text, "Beda orang"));
  for (const label of ["Ya, sama", "Lakban itu barang"]) isRight(text, ["Budi", "Sari"], ["Sari > Budi 75000"], answer(text, label));
  assert.equal(rows(lines(text), answer(text, "Lakban itu barang"))[1], "Budi | lakban | 50000 | all");
});

test("a full name in one line and the first name behind dibayar in another", () => {
  assert.deepEqual(texts("Andi Pratomo beli es batu 26rb / arang 223rb dibayar Tono / es batu 83rb dibayar Andi"), ["Andi Pratomo dan Andi orang yang sama?"]);
  isRight("ayam 100rb dibayar budi santoso / Sari", ["Budi Santoso", "Sari"], ["Sari > Budi Santoso 50000"]);
});

test("other ways to say which Budi", () => {
  for (const [one, two] of [["\"A\"", "\"B\""], ["[A]", "[B]"], ["dari RT1", "dari RT2"], ["RT 001", "RT 002"], ["A.", "B."], ["RT1 RW2", "RT1 RW3"], ["blok A", "blok B"]]) {
    const text = `Budi ${one} 100rb / Budi ${two} 50rb / Sari`;
    assert.deepEqual(texts(text), [], text);
    assert.match(transfers(text).join(), /^Sari > Budi \S+(?: \S+)? 50000$/, text);
  }
  for (const [one, two] of [["M. Santoso", "M. Hartono"], ["yang kantor", "yang rumah"], ["II", "III"], ["satu", "dua"]]) {
    const text = `Budi ${one} 100rb / Budi ${two} 50rb / Sari`;
    assert.equal(texts(text).length, 1, text);
    assert.match(transfers(text, answer(text, "Beda orang")).join(), /^Sari > Budi .+ 50000$/, text);
    isRight(text, ["Budi", "Sari"], ["Sari > Budi 75000"], answer(text, "Barang, Budi-nya cuma satu"));
  }
  assert.equal(texts("sari 90rb buat budi santoso sama budi hartono").length, 1);
});

test("a thing that may be a surname is still a thing elsewhere", () => {
  assert.deepEqual(texts("Tono 100rb / Tono: terpal 50rb / Tono terpal 20rb / Sari"), ["Tono dan Tono Terpal orang yang sama?"]);
});

test("Budi beside Budi A and Budi B is one question", () => {
  const text = "Budi A 100rb / Budi B 50rb / Budi 30rb / Sari";
  assert.deepEqual(texts(text), ["Budi itu Budi A, Budi B, atau orang lain?"]);
  isRight(text, ["Budi A", "Budi B", "Sari"], ["Budi B > Budi A 10000", "Sari > Budi A 60000"], answer(text, "Budi A"));
});

test("Budi S may be Budi Santoso", () => {
  const text = "Budi S: ayam 100rb / Budi Santoso: arang 50rb / Sari";
  assert.deepEqual(texts(text), ["Budi S dan Budi Santoso orang yang sama?"]);
  // Two others are certain: "a name" does not say yet that Dewi S is somebody else.
  const more = "Dewi A 100rb / Dewi S 50rb / Dewi Sartika 30rb / Tono";
  assert.deepEqual(texts(more), ["Dewi Sartika itu nama orang, atau barang yang dibeli Dewi?"]);
  assert.deepEqual(texts(more, answer(more, "Nama orang")), ["Dewi S dan Dewi Sartika orang yang sama?"]);
});

test("one Budi Santoso alone needs no question", () => {
  for (const text of ["Budi Santoso 100rb / Sari", "budi santoso ayam 100rb / Sari", "Budi Santoso: 100rb / Sari", "Budi Santoso: ayam 100rb / Sari", "Budi Santoso 60rb / Budi Santoso 40rb / Sari", "Budi A 100rb / Sari"]) {
    const read = readNotes(lines(text));
    assert.equal(read.isComplete, true, text);
    assert.deepEqual(read.questions, [], text);
    assert.match(transfers(text).join(), /^Sari > Budi.* 50000$/, text);
  }
});

test("names without an amount", () => {
  const text = "Sari 90rb / Budi Santoso / Budi Hartono";
  assert.deepEqual(texts(text), ["Budi Santoso dan Budi Hartono itu orang yang beda?"]);
  assert.equal(readNotes(lines(text), answer(text, "Ya, beda orang")).people.length, 3);
  isRight("Yang ikut: Budi Santoso, Budi Hartono, Sari / Sari 90rb", ["Budi Santoso", "Budi Hartono", "Sari"], ["Budi Santoso > Sari 30000", "Budi Hartono > Sari 30000"]);
  isRight("Yang ikut Budi A Budi B Sari / Sari 90rb", ["Budi A", "Budi B", "Sari"], ["Budi A > Sari 30000", "Budi B > Sari 30000"]);
  assert.deepEqual(texts("Sari 90rb / Memet A / Memet B"), ["Memet A ikut patungan?", "Memet B ikut patungan?"]);
  assert.equal(readNotes("Sari 90rb\nMemet A\nMemet B", { answers: { "joins|memet a": "yes", "joins|memet b": "yes" } }).people.length, 3);
});

test("a copied chat, payments, and who does not share", () => {
  isRight("[29/12/26 19.01] Budi A: ayam 100rb / [29/12/26 19.02] Budi B: arang 50rb / [29/12/26 19.03] Sari: aku ikut ya", ["Budi A", "Budi B", "Sari"], ["Sari > Budi A 50000"]);
  isRight("Budi A 100rb / Budi B 50rb / Sari / Sari udah tf Budi A 20rb", ["Budi A", "Budi B", "Sari"], ["Sari > Budi A 30000"]);
  isRight("Budi A 100rb / Budi B: es 60rb tanpa Budi A / Sari", ["Budi A", "Budi B", "Sari"], ["Budi B > Budi A 3333", "Sari > Budi A 63333"]);
});

test("in and paid nothing", () => {
  for (const line of ["Sari: 0", "Sari: 0rb", "Sari: Rp0", "Sari: Rp 0", "Sari: Rp. 0,-", "Sari 0", "Sari 0rb", "Sari Rp 0", "Sari: nol", "sari: 0"]) {
    const text = `Andi: 100rb / ${line}`;
    isRight(text, ["Andi", "Sari"], ["Sari > Andi 50000"]);
    assert.deepEqual(readNotes(lines(text)).unread, [], line);
  }
  assert.equal(rows("Andi: 100rb\nSari: 0\narang 50rb")[1], "? | arang | 50000 | all"); // neither of them for certain
  assert.equal(rows("Andi: 100rb\nSari: 10rb")[1], "Sari |  | 10000 | all");
});

test("the text for the group names both", () => {
  const text = groupText(summarize(readNotes("Budi RT1 100rb\nBudi RT2 50rb\nSari")));
  assert.match(text, /• Budi RT1: Rp.100\.000\n• Budi RT2: Rp.50\.000/);
  assert.match(text, /Sari → Budi RT1 Rp.50\.000/);
});

test("nothing that is only used inside comes out", () => {
  for (const text of ["Budi RT1: kado Budi 2 100rb tanpa Budi RT2\nBudi RT2 50rb?\nSari", "Budi 1 tf\nBudi 2 100rb utang\nkita berlima\nBudi A ga ikut villa", "Budi A sama Budi B bayar villa 1jt\nSari udah tf Budi 1"]) {
    const read = readNotes(text);
    assert.doesNotMatch(JSON.stringify([read, summarize(read)]), /[\ua000-\ua00a]/, text);
  }
});

test("answers and taps kept by an earlier version do not break the note", () => {
  const kept = new Map();
  const storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: (key) => kept.delete(key) };
  const text = "Budi 1 100rb\nBudi 2: ayam 50rb\nBudi A\nSari";
  saveNotes(storage, {
    ...createNotes(), text, people: ["Budi"],
    answers: { "amount|Budi 1 100rb#1|0": "skip", "payer|Budi 2: ayam 50rb#1|0": "Budi", "joins|budi": "yes", "same|budi|budi a": "yes", "scope|x": "all" },
    edits: { "Budi 1 100rb#1|1": { payer: "budi", sharers: { budi: false } }, "Budi 1 100rb#1|0": { payer: "budi" } },
    sent: [{ id: 1, from: "sari", to: "budi", fromName: "Sari", toName: "Budi", amount: 75000, rounding: 0, seen: 0 }],
  });
  const notes = loadNotes(storage);
  const read = readNotes(notes.text, notes);
  assert.ok(read.people.length >= 4);
  assert.equal(read.isComplete, false); // who Budi is has to be said now
  groupText(summarize(read, notes));
});

test("a tick for a Budi who is now two people is shown, not counted", () => {
  const sent = [{ id: 1, from: "sari", to: "budi", fromName: "Sari", toName: "Budi", amount: 75000, rounding: 0, seen: 0 }];
  const read = readNotes("Budi A 100rb\nBudi B 50rb\nSari", { sent });
  assert.equal(read.isComplete, false);
  assert.match(read.payments[0].reason, /Budi tidak ada lagi/);
});

test("long names are not cut to the same text", () => {
  const fits = (text) => text.length <= 14;
  assert.equal(shortenMiddle("Budi Santoso Wijaya", fits), "Budi Sa…Wijaya");
  assert.notEqual(shortenMiddle("Budi Perumahan Griya A", fits), shortenMiddle("Budi Perumahan Griya B", fits));
  assert.ok(shortenMiddle("Budi Santoso", () => false).length <= 3);
  isRight("[29/12/26 19.01] Muhammad Rizky Ramadhan A: ayam 100rb / [29/12/26 19.02] Muhammad Rizky Ramadhan B: arang 50rb / [29/12/26 19.03] Sari: 0", ["Muhammad Rizky Ramadhan A", "Muhammad Rizky Ramadhan B", "Sari"], ["Sari > Muhammad Rizky Ramadhan A 50000"]);
});
