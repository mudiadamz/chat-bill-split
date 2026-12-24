// "Rin" may be Rina, Rini or somebody else. It is asked, never guessed.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readNotes } from "../src/read-notes.js";
import { addAnswer, createNotes, loadNotes, saveNotes } from "../src/saved-notes.js";
import { groupText, summarize } from "../src/summary.js";
import { names, paid, questions, rows } from "./helpers.js";

const NOTE = `Rina: pizza 210rb
Rini: es teh 48rb
andika bayar parkir 10rb
Kak Andi beli martabak 75rb
Andi beli tisu 12rb
Rin: gelas 15rb
Dewi belum bayar`;

const shorts = (text, options) => questions(text, options).filter(({ kind }) => kind === "short");
const pick = (question, label, answers = {}) => addAnswer(answers, question, question.options.find((option) => option.label === label).value);
const labels = (question) => question.options.map(({ label }) => label);

function answerApart() {
  const same = questions(NOTE).find(({ kind }) => kind === "same");
  assert.equal(same.text, "Rina dan Rini orang yang sama?");
  return addAnswer({}, same, "no");
}

test("a short name with two candidates is asked about once, and the result is not complete", () => {
  const answers = answerApart();
  const read = readNotes(NOTE, { answers });
  assert.deepEqual(read.questions.map(({ text }) => text), ["Rin itu Rina, Rini, atau orang lain?"]);
  assert.deepEqual(labels(read.questions[0]), ["Rina", "Rini", "Orang lain"]);
  assert.equal(read.questions[0].line, "Rin: gelas 15rb");
  assert.equal(read.isComplete, false);
  assert.match(groupText(summarize(read)), /belum lengkap/);
});

test("choosing Rini gives five people, somebody else six", () => {
  const answers = answerApart();
  const [question] = shorts(NOTE, { answers });
  const share = (label) => {
    const read = readNotes(NOTE, { answers: pick(question, label, answers) });
    assert.equal(read.isComplete, true);
    const { total, count, balances } = summarize(read);
    return [total, count, Math.floor(balances.at(-1).share)];
  };
  assert.deepEqual(share("Rini"), [370000, 5, 74000]);
  assert.deepEqual(share("Rina"), [370000, 5, 74000]);
  assert.deepEqual(share("Orang lain").slice(0, 2), [370000, 6]);
  assert.ok(Math.abs(share("Orang lain")[2] - 61667) <= 1);
  assert.ok(rows(NOTE, { answers: pick(question, "Rini", answers) }).includes("Rini | gelas | 15000 | all"));
});

test("the answer is kept beside the note", () => {
  const kept = new Map();
  const storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: (key) => kept.delete(key) };
  const answers = answerApart();
  saveNotes(storage, { ...createNotes(), text: NOTE, answers: pick(shorts(NOTE, { answers })[0], "Rini", answers) });
  const notes = loadNotes(storage);
  assert.equal(notes.text, NOTE);
  assert.deepEqual(names(notes.text, notes), ["Rina", "Rini", "Andika", "Andi", "Dewi"]);
  assert.equal(readNotes(notes.text, notes).isComplete, true);
});

for (const [short, long] of [["Dod", "Dodi"], ["Ndi", "Andi"], ["Bud", "Budi"], ["Riz", "Muhammad Rizky"]]) {
  for (const text of [`${long}: ayam 100rb\n${short}: es 20rb\nSari`, `${short}: es 20rb\n${long}: ayam 100rb\nSari`]) {
    test(`one candidate: ${text.replace(/\n/g, " / ")}`, () => {
      const [question, ...more] = questions(text);
      assert.deepEqual(more, []);
      assert.equal(question.text, `${short} itu ${long} atau orang lain?`);
      assert.deepEqual(names(text, { answers: pick(question, long) }).sort(), [long, "Sari"].sort());
      assert.deepEqual(questions(text, { answers: pick(question, long) }), []);
      assert.equal(names(text, { answers: pick(question, "Orang lain") }).length, 3);
      assert.deepEqual(questions(text, { answers: pick(question, "Orang lain") }), []);
    });
  }
}

test("one letter more is asked the way it was", () => {
  assert.deepEqual(questions("Rina: ayam 100rb\nRinaa: es 20rb").map(({ text }) => text), ["Rina dan Rinaa orang yang sama?"]);
});

test("a new candidate is asked about, the answered ones are not", () => {
  const answers = pick(shorts(NOTE)[0], "Orang lain", answerApart());
  const [question] = questions(`${NOTE}\nRinto: kue 20rb`, { answers });
  assert.equal(question.text, "Rin itu Rinto atau orang lain?");
});

test("only in a payment: whoever got the money is not a candidate", () => {
  const text = "Rina: pizza 210rb\nRini: es 48rb\nDewi\nRin udah tf Rina 50rb";
  const answers = { "same|rina|rini": "no" };
  const [question, ...more] = questions(text, { answers });
  assert.deepEqual(more, []);
  assert.equal(question.text, "Rin itu Rini atau orang lain?");
  assert.deepEqual(paid(text, { answers: pick(question, "Rini", answers) }), ["Rini > Rina 50000"]);
  assert.equal(readNotes(text, { answers: pick(question, "Rini", answers) }).isComplete, true);
  // Somebody else: then whether that person takes part is asked, as before.
  const other = pick(question, "Orang lain", answers);
  assert.deepEqual(questions(text, { answers: other }).map(({ text: asked }) => asked), ["Rin ikut patungan?"]);
  assert.deepEqual(paid(text, { answers: { ...other, "joins|rin": "yes" } }), ["Rin > Rina 50000"]);
});

test("the receiver of a payment, also in small letters", () => {
  for (const line of ["Dewi udah tf Rin 50rb", "dewi udah tf rin 50rb"]) {
    const text = `Rina: pizza 210rb\nDewi\n${line}`;
    const [question] = questions(text);
    assert.equal(question?.text, "Rin itu Rina atau orang lain?", line);
    assert.deepEqual(paid(text, { answers: pick(question, "Rina") }), ["Dewi > Rina 50000"]);
  }
});

test("in the list of who takes part", () => {
  const text = "Yang ikut: Rin, Dewi, Budi\nRina: pizza 210rb";
  const [question] = questions(text);
  assert.equal(question.text, "Rin itu Rina atau orang lain?");
  assert.deepEqual(names(text, { answers: pick(question, "Rina") }), ["Rina", "Dewi", "Budi"]);
  assert.deepEqual(questions("Yang ikut: Rin, Rina, Rini\nRina: pizza 210rb"), []);
});

test("in who an expense is for or not for", () => {
  for (const [line, sharers] of [["Budi: kopi 40rb buat Rin sama Dewi", "Rina,Dewi"], ["Budi: kopi 40rb buat rin sama dewi", "Rina,Dewi"],
    ["Budi: kopi 40rb buat Dewi, Rin", "Rina,Dewi"], ["Budi: kopi 40rb tanpa rin", "Dewi,Budi"]]) {
    const text = `Rina: pizza 210rb\nDewi\n${line}`;
    const [question, ...more] = questions(text);
    assert.equal(question?.text, "Rin itu Rina atau orang lain?", line);
    assert.deepEqual(more, [], line);
    assert.equal(rows(text, { answers: pick(question, "Rina") })[1], `Budi | kopi | 40000 | ${sharers}`, line);
  }
});

test("a short name alone on a line, or above a list", () => {
  for (const text of ["Rina: pizza 210rb\nDewi\nRin", "Rina: pizza 210rb\nDewi\nRin:\n- gelas 15rb"]) {
    const [question] = shorts(text);
    assert.equal(question?.text, "Rin itu Rina atau orang lain?");
    const answers = pick(question, "Rina");
    assert.deepEqual(questions(text, { answers }), []);
    assert.deepEqual(names(text, { answers }), ["Rina", "Dewi"]);
  }
  assert.equal(rows("Rina: pizza 210rb\nDewi\nRin:\n- gelas 15rb", { answers: { "same|rina|rin": "yes" } })[1], "Rina | gelas | 15000 | all");
});

test("two ordinary first names are two people, unless the short one is only mentioned in passing", () => {
  assert.deepEqual(questions("Andi: ayam 100rb\nAndika: es 20rb"), []);
  assert.deepEqual(questions("Rani: ayam 100rb\nAni: es 20rb\nSari\nAri"), []);
  assert.deepEqual(questions("Rani: ayam 100rb\nBudi: es 20rb buat Ani"), []);
  assert.deepEqual(questions("Yang ikut: Andi, Andika\nAndika: es 20rb buat Andi"), []);
  assert.equal(questions("Andika: ayam 100rb\nBudi: es 20rb buat Andi sama Budi")[0]?.text, "Andi itu Andika atau orang lain?");
  assert.equal(questions("Andika: ayam 100rb\nBudi\nAndi udah tf Budi 50rb")[0]?.text, "Andi itu Andika atau orang lain?");
});

test("two senders in one chat, and two names for one thing, are two people", () => {
  assert.deepEqual(questions("[24/12 10.30] Rina: ayam 100rb\n[24/12 10.31] Rin: es 20rb"), []);
  assert.deepEqual(questions("Rina: ayam 100rb\nRin: es 20rb buat Rin sama Rina"), []);
});

test("the full name is shown when the short one came first", () => {
  const text = "Rin: gelas 15rb\nRini: es 48rb";
  assert.deepEqual(names(text, { answers: pick(questions(text)[0], "Rini") }), ["Rini"]);
});

test("an answer holds when the lines change places", () => {
  assert.deepEqual(questions("Rini: es 48rb\nRina: pizza 210rb", { answers: { "same|rina|rini": "no" } }), []);
});

test("a short name in front of an amount, without a verb", () => {
  for (const line of ["Rin 15rb", "Rin gelas 15rb", "rin gelas 15rb"]) {
    const text = `Rina: pizza 210rb\nDewi\n${line}`;
    const [question] = questions(text);
    assert.equal(question?.kind, "payer", line);
    assert.equal(question.options[0].label, "Rin itu orangnya");
    const answers = addAnswer({}, question, question.options[0].value);
    assert.deepEqual(questions(text, { answers }).map((asked) => asked.text), ["Rin itu Rina atau orang lain?"]);
  }
});

test("a short name that sent something without an amount is shown", () => {
  const { unread, isComplete } = readNotes("Rina: pizza 210rb\nDewi\nRin udah transfer Rina");
  assert.equal(isComplete, false);
  assert.match(unread[0].reason, /Belum ada jumlahnya/);
});
