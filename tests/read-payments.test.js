// Money that friends already sent each other, as it is written in a chat.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readNotes } from "../src/read-notes.js";
import { summarize } from "../src/summary.js";
import { kinds, paid, questions, rows } from "./helpers.js";

const GROUP = "Yang ikut: Andi, Budi, Sari, Dodi, Rina\nAndi: ayam 200rb\n";
const EXPENSES = ["Andi | ayam | 200000 | all"];

const sent = (line, expected, { asks = [] } = {}) => test(`sent: ${line.replace(/\n/g, " / ")}`, () => {
  assert.deepEqual(paid(GROUP + line), expected);
  assert.deepEqual(rows(GROUP + line), EXPENSES);
  assert.deepEqual(kinds(GROUP + line), asks);
});
const chat = (sender, text) => `[24/12 10.30] ${sender}: ${text}`;

for (const line of [
  "Dodi udah transfer Andi 50rb", "Dodi sudah tf ke Andi 50rb", "Dodi udah bayar ke Andi 50rb", "Dodi udah bayar Andi 50rb", "Dodi udah balikin Andi 50rb",
  "Andi udah terima 50rb dari Dodi", "Andi udah nerima dari Dodi 50rb", "dodi uda trf andi 50k ya", "Dodi dah tf 50rb ke Andi", "50rb udah ditransfer Dodi ke Andi",
  "Andi udah ditransfer Dodi 50rb", "Andi udah ditf sama Dodi 50rb", "Dodi udah transfer Andi 50rb buat ayam", "Dodi udah tf ke rek BCA Andi 50rb",
  "Dodi udah kasih Andi 50rb", "Dodi tadi transfer ke Andi 50rb", "Dodi udah transfer ke Andi: 50rb", "Dodi udah bayar utang ke Andi 50rb",
  "Dodi tf Andi 50rb barusan", "Andi udah dibayar Dodi 50rb", "50rb dari Dodi ke Andi udah masuk", "Dodi udah tf Andi lima puluh ribu",
  "Udah transfer:\n- Dodi ke Andi 50rb", "Sudah ditransfer:\nDodi → Andi Rp 50.000", "Dodi: udah tf Andi 50rb",
  chat("Dodi", "udah tf Andi 50rb ya"), chat("Dodi", "ndi, udah gue transfer ke Andi ya 50rb"), chat("Andi", "Dodi udah tf ke gue 50rb"),
  chat("Andi", "udah terima 50rb dari Dodi, terima kasih ya"), chat("Dodi", "Andi udah gue tf 50rb ya"), chat("Rina", "Dodi udah transfer Andi 50rb"),
  chat("Andi", "dari Dodi udah masuk 50rb"), chat("Dodi", "aku udah balikin 50rb ke Andi"),
]) sent(line, ["Dodi > Andi 50000"]);

sent("Dodi udah tf Andi 50rb, Rina udah tf Andi 40rb", ["Dodi > Andi 50000", "Rina > Andi 40000"]);
sent(chat("Dodi", "udah tf 50rb ke Andi, 20rb ke Sari"), ["Dodi > Andi 50000", "Dodi > Sari 20000"]);

test("an expense and a payment on one line", () => {
  assert.deepEqual(rows(`${GROUP}Dodi beli es 20rb, udah tf Andi 50rb`), [...EXPENSES, "Dodi | es | 20000 | all"]);
  assert.deepEqual(paid(`${GROUP}Dodi beli es 20rb, udah tf Andi 50rb`), ["Dodi > Andi 50000"]);
});

const asked = (line, kind) => test(`asked (${kind}): ${line.replace(/\n/g, " / ")}`, () => {
  assert.deepEqual(kinds(GROUP + line), [kind]);
  assert.deepEqual(paid(GROUP + line), []);
  assert.deepEqual(rows(GROUP + line), EXPENSES);
});
asked(chat("Dodi", "udah transfer 50rb ya"), "to");
asked("Dodi udah transfer 50rb", "to");
asked("Dodi 50rb udah tf", "to");
asked("udah transfer ke Andi 50rb", "from");
asked("Andi udah terima 50rb", "from");
asked(chat("Dodi", "Andi udah transfer 50rb ya"), "way");
asked("Dodi transfer ke Andi 50rb", "counts");
asked("Dodi → Andi 50rb", "counts");
asked("Dodi udah transfer Andi 50rb?", "counts");
asked("Dodi bayar Andi 50rb", "counts");
asked("Dodi udah tf Andi 50", "amount");

const answered = (line, value, expected) => test(`answered ${value}: ${line}`, () => {
  const [{ key }] = questions(GROUP + line);
  assert.deepEqual(paid(GROUP + line, { answers: { [key]: value } }), expected);
  assert.deepEqual(kinds(GROUP + line, { answers: { [key]: value } }), []);
});
answered("Dodi udah transfer 50rb", "Sari", ["Dodi > Sari 50000"]);
answered("Andi udah terima 50rb", "Rina", ["Rina > Andi 50000"]);
answered(chat("Dodi", "Andi udah transfer 50rb ya"), "forth", ["Andi > Dodi 50000"]);
answered(chat("Dodi", "Andi udah transfer 50rb ya"), "back", ["Dodi > Andi 50000"]);
answered("Dodi bayar Andi 50rb", "yes", ["Dodi > Andi 50000"]);
answered("Dodi bayar Andi 50rb", "no", []);
answered("Dodi udah tf Andi 50", 50000, ["Dodi > Andi 50000"]);

test("money sent for a thing, not to a friend, can be said in the answer", () => {
  const text = `${GROUP}Dodi udah transfer 50rb`;
  const [{ key, options }] = questions(text);
  const { value } = options.find(({ label }) => /belanja/.test(label));
  assert.deepEqual(rows(text, { answers: { [key]: value } }), [...EXPENSES, "Dodi |  | 50000 | all"]);
});

test("one question for a whole list of who has sent", () => {
  const text = `${GROUP}Yang udah transfer:\nDodi 40rb\nRina 40rb\n\nBudi es 10rb`;
  const [{ key }, ...more] = questions(text);
  assert.equal(more.length, 0);
  assert.deepEqual(paid(text, { answers: { [key]: "Andi" } }), ["Dodi > Andi 40000", "Rina > Andi 40000"]);
  assert.deepEqual(rows(text), [...EXPENSES, "Budi | es | 10000 | all"]);
});

for (const line of ["Dodi mau transfer Andi 50rb", "Dodi nanti transfer Andi 50rb", "Dodi belum transfer Andi 50rb", "tolong transfer ke Andi 50rb ya",
  "Dodi tolong transfer Andi 50rb", "Dodi belum sempet tf Andi 50rb", "Dodi besok bayar ke Andi 50rb", "kalo udah transfer Andi 50rb kabarin ya", chat("Dodi", "nanti gue tf 50rb ya")]) {
  test(`not sent: ${line}`, () => {
    const read = readNotes(GROUP + line);
    assert.deepEqual(paid(GROUP + line), []);
    assert.deepEqual(rows(GROUP + line), EXPENSES);
    assert.deepEqual(read.questions, []);
    assert.ok(read.unread.some(({ text }) => text.includes("50rb")));
  });
}

for (const line of ["Dodi udah transfer Andi", "Dodi udah transfer", chat("Dodi", "udah tf ya bro"), "Udah transfer: Dodi"]) {
  test(`no amount: ${line}`, () => {
    const { unread, isComplete } = readNotes(GROUP + line);
    assert.deepEqual(paid(GROUP + line), []);
    assert.equal(isComplete, false);
    assert.match(unread[0].reason, /jumlah/);
    const ticked = readNotes(GROUP + line, { sent: [{ id: 1, from: "dodi", to: "andi", fromName: "Dodi", toName: "Andi", amount: 40000, rounding: 0, seen: 0 }] });
    assert.equal(ticked.isComplete, true, "said once more by a tap, so nothing is open");
  });
}

for (const [line, row] of [["Andi bayar makan 200rb", "Andi | makan | 200000 | all"], ["Andi bayar parkir 10rb", "Andi | parkir | 10000 | all"],
  ["Andi udah bayar makan 200rb", "Andi | makan | 200000 | all"], ["Andi udah transfer villa 1jt", "Andi | villa | 1000000 | all"], ["Andi udah bayar 50rb", "Andi |  | 50000 | all"],
  ["Sari tf dp villa 500rb", "Sari | dp villa | 500000 | all"], ["villa 500rb ditransfer Sari", "Sari | villa | 500000 | all"], ["Sari bayar kopi 40rb buat Andi", "Sari | kopi | 40000 | Andi"],
  ["Budi udah bayar tiket masuk 50rb", "Budi | tiket masuk | 50000 | all"], ["makan 200rb udah dibayar Sari", "Sari | makan | 200000 | all"]]) {
  test(`still an expense: ${line}`, () => {
    assert.deepEqual(rows(GROUP + line), [...EXPENSES, row]);
    assert.deepEqual(paid(GROUP + line), []);
    assert.deepEqual(kinds(GROUP + line), []);
  });
}

test("belum bayar is still what it was", () => {
  const { unread, isComplete } = readNotes(`${GROUP}Dodi belum bayar 40rb`);
  assert.equal(unread[0].reason, "Belum dibayar, jadi tidak dihitung.");
  assert.equal(isComplete, false);
  assert.equal(readNotes(`${GROUP}Dodi belum bayar`).isComplete, true);
});

test("somebody who only sent money does not change a share before the answer", () => {
  const text = "Andi 100rb\nBudi\nDodi udah transfer Andi 50rb";
  const [{ key, kind }] = questions(text);
  assert.equal(kind, "joins");
  assert.deepEqual(rows(text), ["Andi |  | 100000 | all"]);
  assert.equal(readNotes(text).people.length, 2);
  assert.deepEqual(paid(text, { answers: { [key]: "yes" } }), ["Dodi > Andi 50000"]);
  const no = readNotes(text, { answers: { [key]: "no" } });
  assert.deepEqual([no.people.length, no.questions.length], [2, 0]);
  assert.ok(no.unread.some(({ reason }) => /tidak ikut/.test(reason)));
});

test("the same payment told by both sides is asked about, and counts once until then", () => {
  const text = `${GROUP}${chat("Dodi", "udah tf Andi 50rb ya")}\n${chat("Andi", "udah terima 50rb dari Dodi")}`;
  const [{ key, kind }] = questions(text);
  assert.equal(kind, "twice");
  assert.deepEqual(paid(text), ["Dodi > Andi 50000"]);
  assert.deepEqual(paid(text, { answers: { [key]: "yes" } }), ["Dodi > Andi 50000"]);
  assert.deepEqual(paid(text, { answers: { [key]: "no" } }), ["Dodi > Andi 50000", "Dodi > Andi 50000"]);
});

// --- ticked on the page ---

const tick = (more) => ({ id: 1, from: "dodi", to: "andi", fromName: "Dodi", toName: "Andi", amount: 40000, rounding: 0, seen: 0, ...more });

test("a ticked payment counts, also after the note has changed", () => {
  assert.deepEqual(paid(GROUP, { sent: [tick()] }), ["Dodi > Andi 40000"]);
  const { transfers } = summarize(readNotes("Andi: ayam 40rb\nDodi", { sent: [tick()] }));
  assert.deepEqual(transfers.map(({ from, to, amount }) => [from, to, amount]), [["Andi", "Dodi", 20000]]);
});

test("a ticked payment of somebody who is gone is shown, not counted", () => {
  const read = readNotes("Andi 100rb\nBudi", { sent: [tick()] });
  assert.equal(read.payments.length, 1);
  assert.equal(read.payments[0].isCounted, false);
  assert.match(read.payments[0].reason, /Dodi/);
  assert.equal(read.isComplete, false);
  assert.doesNotThrow(() => summarize(read));
  assert.equal(readNotes("", { sent: [tick()] }).payments.length, 1);
});

test("in the note after the tick: the same money? One question, counted once until then", () => {
  const text = `${GROUP}Dodi udah transfer Andi 40rb`;
  const [{ key, kind }] = questions(text, { sent: [tick()] });
  assert.equal(kind, "twice");
  assert.deepEqual(paid(text, { sent: [tick()] }), ["Dodi > Andi 40000"]);
  assert.deepEqual(paid(text, { sent: [tick()], answers: { [key]: "no" } }), ["Dodi > Andi 40000", "Dodi > Andi 40000"]);
  assert.deepEqual(paid(text, { sent: [tick()], answers: { [key]: "yes" } }), ["Dodi > Andi 40000"]);
});

test("the same money, but another amount in the note: the written amount counts", () => {
  const text = `${GROUP}Dodi udah transfer Andi 35rb`;
  const [{ key }] = questions(text, { sent: [tick()] });
  assert.deepEqual(paid(text, { sent: [tick()], answers: { [key]: "yes" } }), ["Dodi > Andi 35000"]);
});

test("in the note before the tick: two payments, no question", () => {
  const text = `${GROUP}Dodi udah transfer Andi 20rb`;
  const options = { sent: [tick({ amount: 20000, seen: 1 })] };
  assert.deepEqual(kinds(text, options), []);
  assert.deepEqual(paid(text, options), ["Dodi > Andi 20000", "Dodi > Andi 20000"]);
});

test("a ticked payment follows a name that turns out to be the same person", () => {
  const text = "Andi 100rb\nDoddi 20rb\nDodi";
  const answers = { "same|doddi|dodi": "yes" };
  assert.deepEqual(paid(text, { answers, sent: [tick()] }), ["Doddi > Andi 40000"]);
});

// --- notes typed by hand that were read wrong at first ---

const trio = "Andi: makan 300rb\nBudi, Dodi\n";
const MEAL = "Andi | makan | 300000 | all";
const reads = (line, { payments = [], asks = [], extra = [], isShown } = {}) => test(`by hand: ${line.replace(/\n/g, " / ")}`, () => {
  assert.deepEqual(paid(trio + line), payments);
  assert.deepEqual(rows(trio + line), [MEAL, ...extra]);
  assert.deepEqual(kinds(trio + line), asks);
  if (isShown) assert.ok(readNotes(trio + line).unread.some(({ matters }) => matters));
});
reads("Budi tf parkir 35rb tanpa Dodi", { extra: ["Budi | parkir | 35000 | Andi,Budi"] });
reads("Budi tf tiket masuk 35rb dibayar Dodi", { extra: ["Dodi | tiket masuk | 35000 | all"] });
reads("Budi udah transfer villa 35rb buat Andi", { extra: ["Budi | villa | 35000 | Andi"] });
reads("Andi udh nerima transferan dari Budi 100rb & Dodi 100rb", { payments: ["Budi > Andi 100000"], asks: ["also"] });
reads("Andi udah terima dari Budi 100rb, dari Dodi 90rb", { payments: ["Budi > Andi 100000", "Dodi > Andi 90000"] });
reads("Budi udah kirim 100rb ke Andi, Dodi jg udah kirim 90rb", { payments: ["Budi > Andi 100000"], asks: ["to"] });
reads("Budi dan Dodi udah transfer", { isShown: true });
reads("Budi sama Dodi udah tf Andi 100rb", { isShown: true });
reads("Budi utang Andi 100rb, udah dibayar 50rb", { isShown: true });
reads("Dodi 100rb (belum)", { isShown: true });
reads("Budi 100rb lunas", { asks: ["to"] });
reads("Budi transfer sukses 100rb", { asks: ["to"] });
reads("aku udah transfer ke Andi 100rb", { payments: ["Aku > Andi 100000"], asks: ["who"] });
reads("50rb dari Budi", { asks: ["counts"] });
reads("Budi udah bayar 100rb ke Andi buat makan", { payments: ["Budi > Andi 100000"] });
reads("Budi udah bayar makan ke Andi 100rb", { isShown: true });
reads("Budi td nitip 100rb ke Andi", { asks: ["counts"] });
reads("Budi udah tf Andi 100rb, sisanya 20rb besok", { payments: ["Budi > Andi 100000"] });
reads("Budi bayar parkir 10rb, udah tf 90rb ke Andi", { payments: ["Budi > Andi 90000"], extra: ["Budi | parkir | 10000 | all"] });
reads("Belum transfer:\nBudi 100rb\nDodi 100rb");
reads("Yang belum bayar:\nBudi 100rb\nDodi");
reads("Budi udah transfer Andi 50rb + 50rb", { payments: ["Budi > Andi 50000"], asks: ["also"] });
reads("Budi udah tf Andi 100rb, arang 35rb", { payments: ["Budi > Andi 100000"], asks: ["payer"], extra: ["? | arang | 35000 | all"] });
reads("Budi: done ya 100rb", { asks: ["to"] });
reads("Budi otw transfer Andi 100rb");
reads("UDAH TF KE ANDI:\nBudi: 100rb\nDodi: 50rb\n\nAndi: es 20rb", { payments: ["Budi > Andi 100000", "Dodi > Andi 50000"], extra: ["Andi | es | 20000 | all"] });
reads("Budi udah transfer Andi 50rb\nBudi udah transfer Andi 50rb lagi", { payments: ["Budi > Andi 50000"], asks: ["twice"] });
reads("Andi udah terima 100rb dari kantor", { asks: ["joins"] });
reads("Budi udah kirim bunga ke Andi 100rb", { isShown: true });
reads("[24/12 10.40] Budi: udah tf Andi 90rb, beli es 20rb", { payments: ["Budi > Andi 90000"], extra: ["Budi | es | 20000 | all"] });
reads("Budi 100rb udah masuk, Dodi 90rb udah masuk", { asks: ["to", "to"] });
reads("[24/12 10.40] Andi: Budi 100rb udah masuk, Dodi 90rb udah masuk", { payments: ["Budi > Andi 100000", "Dodi > Andi 90000"] });
reads("Budi udah transfer Rp100.000,- ke Andi", { payments: ["Budi > Andi 100000"] });
reads("Budi sdh trsfr Andi 100rb", { payments: ["Budi > Andi 100000"] });
reads("Budi dh byr Andi 100rb", { payments: ["Budi > Andi 100000"] });
reads("Budi udah setor 100rb", { asks: ["to"] });

test("udah transfer ya Budi 100rb: Budi may be the one who sent it", () => {
  const text = `${trio}udah transfer ya Budi 100rb`;
  const [{ key, options }] = questions(text);
  assert.ok(options.some(({ value }) => value === "Budi"));
  const answers = { [key]: "Budi" };
  const [next] = questions(text, { answers });
  assert.equal(next.kind, "to");
  assert.deepEqual(paid(text, { answers: { ...answers, [next.key]: "Andi" } }), ["Budi > Andi 100000"]);
  assert.deepEqual(paid(text, { answers: { [key]: "Dodi" } }), ["Dodi > Budi 100000"]);
});
