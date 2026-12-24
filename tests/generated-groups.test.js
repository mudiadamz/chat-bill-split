// Made-up groups whose right answer is known before the note is written.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readNotes } from "../src/read-notes.js";
import { settle } from "../src/settle.js";

const NAMES = ["Andi", "Budi", "Sari", "Dodi", "Tono", "Wulan", "Joko", "Mega"];
const ITEMS = ["ayam", "arang", "minuman", "villa", "bensin", "tol", "jagung", "es batu", "kue ulang tahun", "tiket masuk"];

function makeRandom(seed) {
  let state = seed;
  return (limit) => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    return (state >> 8) % limit;
  };
}

function writeAmount(value, random) {
  const ways = [`${value / 1000}rb`, `Rp ${dots(value)}`, dots(value), `${value / 1000} ribu`, String(value), `${value / 1000}k`];
  return ways[random(ways.length)];
}
const dots = (value) => String(value).replace(/\B(?=(\d{3})+$)/g, ".");

function makeGroup(seed) {
  const random = makeRandom(seed);
  const people = NAMES.slice(0, 2 + random(NAMES.length - 1));
  const expenses = [];
  const lines = [`Yang ikut: ${people.join(", ")}`];
  const count = 1 + random(8);
  for (let i = 0; i < count; i++) {
    const payer = people[random(people.length)];
    const item = ITEMS[random(ITEMS.length)];
    const amount = (5 + random(900)) * 1000;
    const without = people.length > 2 && random(3) === 0 ? people[random(people.length)] : null;
    const only = !without && random(4) === 0 ? [...new Set([people[random(people.length)], people[random(people.length)]])] : null;
    const money = writeAmount(amount, random);
    const tail = without ? ` tanpa ${without}` : only ? ` buat ${only.join(" sama ")}` : "";
    lines.push([
      `${payer}: ${item} ${money}${tail}`,
      `${payer} beli ${item} ${money}${tail}`,
      `${payer.toLowerCase()} bayar ${item} ${money}${tail}`,
      `${item} ${money} dibayar ${payer}${tail}`,
      `[24/12 1${random(9)}.3${random(9)}] ${payer}: aku udah beli ${item} ${money}${tail} ya`,
    ][random(5)]);
    expenses.push({ payer: payer.toLowerCase(), item, amount, sharers: (only ?? people.filter((name) => name !== without)).map((name) => name.toLowerCase()).sort() });
  }
  return { text: lines.join("\n"), expenses, people };
}

test("1500 made-up groups are read right and balance to the rupiah", () => {
  for (let seed = 1; seed <= 1500; seed++) {
    const { text, expenses, people } = makeGroup(seed);
    const read = readNotes(text);
    assert.deepEqual(read.questions, [], text);
    assert.deepEqual(read.expenses.map(({ payer, item, amount, sharers }) => ({ payer, item, amount, sharers: [...sharers].sort() })), expenses, text);
    assert.equal(read.people.length, people.length, text);
    checkBalance(read.people.map(({ key }) => key), read.expenses, text);
  }
});

export function checkBalance(keys, expenses, text) {
  const { total, balances, transfers } = settle(keys, expenses);
  const left = new Map(balances.map(({ key, paid, share }) => [key, paid - share]));
  assert.equal(total, expenses.reduce((sum, { amount }) => sum + amount, 0), text);
  assert.equal(balances.reduce((sum, { share }) => sum + share, 0), total, text);
  for (const { from, to, amount } of transfers) {
    assert.ok(Number.isInteger(amount) && amount > 0 && from !== to, text);
    left.set(from, left.get(from) + amount);
    left.set(to, left.get(to) - amount);
  }
  assert.ok([...left.values()].every((value) => value === 0), text);
  assert.ok(transfers.length < Math.max(keys.length, 1), text);
}

test("lines in any shape: every number is counted, asked about or shown", () => {
  const random = makeRandom(77);
  const words = ["Andi", "Budi", "ayam", "beli", "bayar", "180rb", "35.000", "tanpa", "buat", "sama", "Rina", "ga ikut", "2", "x", "dibayar", ",", ":", "udah",
    "transfer", "ke", "1,2jt", "villa", "kopi", "Mbul", "total", "aku", "belum", "gocap", "nanti", "?", "(", ")", "-", "berdua", "per orang", "\n",
    "tf", "terima", "dari", "sudah", "ditransfer", "balikin", "lunas", "→", "udah transfer:"];
  for (let i = 0; i < 12000; i++) {
    const text = Array.from({ length: 2 + random(12) }, () => words[random(words.length)]).join(" ");
    const read = readNotes(text);
    const shown = [...read.expenses.map(({ line }) => line), ...read.payments.map(({ line }) => line), ...read.unread.map((part) => part.text), ...read.questions.map((question) => question.line ?? "")].join("\n");
    for (const amount of text.match(/180rb|35\.000|1,2jt|gocap/g) ?? []) assert.ok(shown.includes(amount), `${JSON.stringify(text)} lost ${amount}`);
    const counted = read.expenses.filter(({ isCounted }) => isCounted);
    const payments = read.payments.filter(({ isCounted }) => isCounted);
    const keys = read.people.map(({ key }) => key);
    checkBalance(keys, counted, text);
    const { balances } = settle(keys, counted, { payments });
    assert.equal(balances.reduce((sum, { left }) => sum + left, 0), 0, text);
    for (const { from, to, amount } of payments) assert.ok(from !== to && Number.isInteger(amount) && amount > 0, text);
  }
});
