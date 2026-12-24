// Notes typed by hand that were read wrong at first, or could easily be.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readNotes } from "../src/read-notes.js";
import { kinds, names, questions, rows } from "./helpers.js";

const check = (text, expected, { asks = [], people } = {}) => test(text.replace(/\n/g, " / ").slice(0, 90), () => {
  assert.deepEqual(rows(text), expected);
  assert.deepEqual(kinds(text), asks);
  if (people) assert.deepEqual(names(text), people);
});

check("Andi = ayam 5kg 180rb\nBudi = arang 35rb + minyak 15rb\nSari = sosis 2 bungkus 70rb\nDodi & Rina belum bayar", [
  "Andi | ayam 5kg | 180000 | all", "Budi | arang | 35000 | all", "Budi | minyak | 15000 | all", "Sari | sosis 2 bungkus | 70000 | all",
], { people: ["Andi", "Budi", "Sari", "Dodi", "Rina"] });
check("[25/12/26, 09.13.01] Andi: siap, aku bensin 250rb sama tol 80rb\n[25/12/26, 09.15.10] Dodi: aku belum keluar uang nih hehe\n[25/12/26, 09.16.10] Rina: aku ga ikut bensin ya",
  ["Andi | bensin | 250000 | Andi,Dodi", "Andi | tol | 80000 | all"]);
check("Andi 180rb Budi 90rb Sari 1,2jt Dodi 0 Rina 0", ["Andi |  | 180000 | all", "Budi |  | 90000 | all", "Sari |  | 1200000 | all"],
  { people: ["Andi", "Budi", "Sari", "Dodi", "Rina"] });
check("1. Andi - ayam 180rb\n2. Budi - minuman 90rb\n3. Dodi", ["Andi | ayam | 180000 | all", "Budi | minuman | 90000 | all"], { people: ["Andi", "Budi", "Dodi"] });
check("tiket bus 4 x 85rb = 340rb, Mega yang bayar\nTono Wulan Joko", ["Mega | tiket bus | 340000 | all"], { people: ["Mega", "Tono", "Wulan", "Joko"] });
check("Andi 100rb buat berdua sama budi\nRina", ["Andi |  | 100000 | Andi,Budi"]);
check("makan siang bakso 5 orang 125rb dibayar Rina\nRina, Andi, Budi, Sari, Dodi", ["Rina | makan siang bakso | 125000 | all"]);
check("Hari 1: Andi makan 200rb, Budi tiket 300rb\nHari 2: Andi makan 150rb", [
  "Andi | makan | 200000 | all", "Budi | tiket | 300000 | all", "Andi | makan | 150000 | all"], { people: ["Andi", "Budi"] });
check("Andi: kue 100rb\nBudi\nRina ga usah bayar\nRina", ["Andi | kue | 100000 | Andi,Budi"]);
check("Bayar villa: Andi 1jt\nBayar makan: Budi 300rb, Sari 200rb", ["Andi |  | 1000000 | all", "Budi |  | 300000 | all", "Sari |  | 200000 | all"]);
check("Andi : 215.000 (ayam + arang)\nSari : -", ["Andi | ayam + arang | 215000 | all"], { people: ["Andi", "Sari"] });
check("andi (ayam 180rb, arang 35rb)\nbudi (minuman 90rb)", ["Andi | ayam | 180000 | all", "Andi | arang | 35000 | all", "Budi | minuman | 90000 | all"]);
check("Yg blm bayar: Dodi, Rina\nAndi 100rb", ["Andi |  | 100000 | all"], { people: ["Dodi", "Rina", "Andi"] });
check("Budi 90rb minum tanpa si Rina\nRina nggak ikutan minum kok\nAndi", ["Budi | minum | 90000 | Budi,Andi"]);
check("kak sari bayar villa 1.2 juta, bang andi bensin 300rb, rina sama dodi belum", ["Sari | villa | 1200000 | all", "Andi | bensin | 300000 | all"].map((row) => row.replace("Sari", "Kak Sari").replace("Andi", "Bang Andi")),
  { people: ["Kak Sari", "Bang Andi", "Rina", "Dodi"] });
check("Andi beli ayam seratus delapan puluh ribu", ["Andi | ayam | 180000 | all"]);
check("Andi dp villa 500rb\nBudi pelunasan villa 700rb", ["Andi | dp villa | 500000 | all", "Budi | pelunasan villa | 700000 | all"]);
check("Andi ayam 180rb, minuman 90rb kecuali Rina\nRina\nSari", ["Andi | ayam | 180000 | all", "Andi | minuman | 90000 | Andi,Sari"], { asks: ["scope"] });
check("Andi: kado Rina 150rb\nRina", ["Andi | kado Rina | 150000 | all"], { asks: ["scope"] });
check("bensin 300rb Budi\nvilla 1,2jt (Andi)", ["? | bensin | 300000 | all", "? | villa | 1200000 | all"], { asks: ["tail"], people: ["Budi", "Andi"] });
check("Sari bayar tol 50rb pp 100rb", ["Sari | tol | ? | all"], { asks: ["amount"] });
check("Memet arang 35rb\nAndi", ["? | Memet arang | 35000 | all"], { asks: ["payer"] });
check("Pengeluaran:\n- Ayam: 180.000 dibayar Andi\nPeserta: 5 orang", ["Andi | Ayam | 180000 | all"], { asks: ["count"], people: ["Andi"] });
check("Andi 100rb\nDodi nyusul hari kedua", ["Andi |  | 100000 | all"], { asks: ["joins"] });
check("udah gue bayar semua ya 560rb, tinggal ganti ke gue. yang ikut andi, budi", ["Aku |  | 560000 | all"], { asks: ["who"], people: ["Aku", "Andi", "Budi"] });

test("one answer about the names behind the amounts holds for all of them", () => {
  assert.deepEqual(rows("bensin 300rb Budi\nvilla 1,2jt (Andi)", { answers: { "tail|payer": "yes" } }), ["Budi | bensin | 300000 | all", "Andi | villa | 1200000 | all"]);
});

test("a nickname in front of a thing can be named as the payer", () => {
  const text = "Memet arang 35rb\nAndi";
  const [{ key, options }] = questions(text);
  assert.equal(options[0].value, "@Memet");
  assert.deepEqual(rows(text, { answers: { [key]: "@Memet" } }), ["Memet | arang | 35000 | all"]);
});

test("a total that fits is not a problem, one that does not is", () => {
  assert.equal(readNotes("Total 305rb\nAndi 215rb\nBudi 90rb").isComplete, true);
  assert.equal(readNotes("Total 400rb\nAndi 215rb\nBudi 90rb").isComplete, false);
});

test("per person is counted for everybody who shares", () => {
  const text = "Mega talangin tiket 45rb per orang\nTono\nJoko";
  const [{ key }] = questions(text);
  assert.deepEqual(rows(text, { answers: { [key]: "each" } }), ["Mega | tiket | 135000 | all"]);
});
