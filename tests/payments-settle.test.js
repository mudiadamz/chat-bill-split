// Money that was already sent: what is left to send, to the rupiah.
import assert from "node:assert/strict";
import { test } from "node:test";
import { settle } from "../src/settle.js";

const all = ["a", "b", "c"];
const expenses = [{ payer: "a", amount: 90000, sharers: all }];
const sum = (values) => values.reduce((total, value) => total + value, 0);
const pay = (from, to, amount, more = {}) => ({ from, to, amount, ...more });
const plain = (transfers) => transfers.map(({ from, to, amount }) => `${from}>${to} ${amount}`);

test("a payment changes what is left, not the total or a share", () => {
  const before = settle(all, expenses);
  const after = settle(all, expenses, { payments: [pay("b", "a", 10000)] });
  assert.equal(after.total, before.total);
  assert.deepEqual(after.balances.map(({ paid, share }) => [paid, share]), before.balances.map(({ paid, share }) => [paid, share]));
  assert.deepEqual(plain(after.transfers), ["b>a 20000", "c>a 30000"]);
  assert.equal(sum(after.balances.map(({ left }) => left)), 0);
});

test("everything sent leaves nothing", () => {
  assert.deepEqual(settle(all, expenses, { payments: [pay("b", "a", 30000), pay("c", "a", 30000)] }).transfers, []);
});

test("who sent too much gets it back", () => {
  assert.deepEqual(plain(settle(all, expenses, { payments: [pay("b", "a", 50000), pay("c", "a", 30000)] }).transfers), ["a>b 20000"]);
});

test("too much from one friend and too little from another", () => {
  assert.deepEqual(plain(settle(all, expenses, { payments: [pay("b", "a", 50000)] }).transfers), ["c>a 10000", "c>b 20000"]);
});

test("a payment nobody asked for is settled too", () => {
  const { transfers, balances } = settle(all, expenses, { payments: [pay("b", "c", 30000)] });
  assert.deepEqual(plain(transfers), ["c>a 60000"]);
  assert.equal(sum(balances.map(({ left }) => left)), 0);
});

test("the other transfers stay the same when one is sent", () => {
  const keys = ["a", "b", "c", "d", "e"];
  const bill = [{ payer: "a", amount: 100001, sharers: keys }, { payer: "b", amount: 70000, sharers: keys }, { payer: "c", amount: 9000, sharers: ["d", "e"] }];
  const { transfers } = settle(keys, bill);
  for (const [index, transfer] of transfers.entries()) {
    assert.deepEqual(plain(settle(keys, bill, { payments: [transfer] }).transfers), plain(transfers.filter((_, other) => other !== index)));
  }
});

const third = [{ payer: "a", amount: 100000, sharers: all }];

test("a rounded transfer that is ticked leaves no small rest, rounded or not", () => {
  const { transfers } = settle(all, third, { roundTo: 500 });
  assert.deepEqual(transfers.map(({ amount, exact }) => [amount, exact]), [[33500, 33333], [33500, 33333]]);
  const payments = transfers.map(({ from, to, amount, exact }) => pay(from, to, amount, { rounding: amount - exact }));
  for (const roundTo of [0, 500]) {
    assert.deepEqual(settle(all, third, { roundTo, payments }).transfers, [], String(roundTo));
    assert.equal(settle(all, third, { roundTo, payments: payments.slice(0, 1) }).transfers.length, 1);
  }
});

test("a rounded amount written in the note counts as that transfer while rounding is on", () => {
  const payments = [pay("b", "a", 33500), pay("c", "a", 33500)];
  assert.deepEqual(settle(all, third, { roundTo: 500, payments }).transfers, []);
  assert.deepEqual(plain(settle(all, third, { payments }).transfers), ["a>b 167", "a>c 167"]);
});

test("while rounding is on, nobody is asked for less than 500 after a payment", () => {
  assert.deepEqual(settle(all, third, { roundTo: 500, payments: [pay("b", "a", 33000), pay("c", "a", 33700)] }).transfers, []);
});

test("random groups and payments: always zero together, and paying what is left ends it", () => {
  let state = 5;
  const random = (limit) => (state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff, (state >> 8) % limit);
  for (let round = 0; round < 2000; round++) {
    const keys = ["a", "b", "c", "d", "e", "f"].slice(0, 2 + random(5));
    const bill = Array.from({ length: 1 + random(5) }, () => ({ payer: keys[random(keys.length)], amount: 1 + random(500000), sharers: keys.filter((_, index) => index === 0 || random(4)) }));
    const payments = Array.from({ length: random(4) }, () => pay(keys[random(keys.length)], keys[random(keys.length)], 1 + random(90000))).filter(({ from, to }) => from !== to);
    const roundTo = random(2) * 500;
    const first = settle(keys, bill, { payments, roundTo });
    assert.equal(sum(first.balances.map(({ left }) => left)), 0);
    if (!roundTo) for (const { key, left } of first.balances) {
      assert.equal(sum(first.transfers.map(({ from, to, amount }) => (to === key ? amount : from === key ? -amount : 0))), left);
    }
    const sent = [...payments];
    let last = first;
    for (let count = 0; last.transfers.length > 0; count++) {
      assert.ok(count < 40);
      const [{ from, to, amount, exact }] = last.transfers;
      sent.push(pay(from, to, amount, { rounding: amount - exact }));
      const next = settle(keys, bill, { payments: sent, roundTo });
      assert.deepEqual(plain(next.transfers), plain(last.transfers.slice(1)));
      last = next;
    }
  }
});

test("a small transfer that was asked for from the start stays when somebody else has paid", () => {
  const bill = [{ payer: "a", amount: 30000, sharers: ["b"] }, { payer: "a", amount: 400, sharers: ["c"] }];
  assert.deepEqual(plain(settle(all, bill, { roundTo: 500 }).transfers), ["b>a 30000", "c>a 500"]);
  assert.deepEqual(plain(settle(all, bill, { roundTo: 500, payments: [pay("b", "a", 30000)] }).transfers), ["c>a 500"]);
});
