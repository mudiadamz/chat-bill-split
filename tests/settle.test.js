import assert from "node:assert/strict";
import { test } from "node:test";
import { settle } from "../src/settle.js";

const all = ["a", "b", "c"];
const sum = (values) => values.reduce((total, value) => total + value, 0);

test("three people, one paid", () => {
  const result = settle(all, [{ payer: "a", amount: 90000, sharers: all }]);
  assert.equal(result.total, 90000);
  assert.deepEqual(result.transfers, [{ from: "b", to: "a", exact: 30000, amount: 30000 }, { from: "c", to: "a", exact: 30000, amount: 30000 }]);
});

test("an amount that cannot be divided is still exact", () => {
  const { balances, transfers } = settle(all, [{ payer: "a", amount: 100000, sharers: all }]);
  assert.equal(sum(balances.map(({ share }) => share)), 100000);
  assert.equal(sum(transfers.map(({ amount }) => amount)), balances[0].paid - balances[0].share);
});

test("the odd rupiah do not always land on the same person", () => {
  const expenses = [1, 2, 3].map(() => ({ payer: "a", amount: 100, sharers: all }));
  assert.deepEqual(settle(all, expenses).balances.map(({ share }) => share), [100, 100, 100]);
});

test("a pair that fits exactly settles in one transfer", () => {
  const { transfers } = settle(["a", "b", "c", "d"], [
    { payer: "a", amount: 50, sharers: ["c"] }, { payer: "b", amount: 70, sharers: ["d"] },
  ]);
  assert.equal(transfers.length, 2);
});

test("everybody paid the same", () => {
  assert.deepEqual(settle(all, all.map((payer) => ({ payer, amount: 30, sharers: all }))).transfers, []);
});

test("rounding: every transfer to the nearest 500, and who gets less or more", () => {
  const result = settle(all, [{ payer: "a", amount: 100000, sharers: all }], { roundTo: 500 });
  assert.deepEqual(result.transfers.map(({ amount }) => amount), [33500, 33500]);
  assert.deepEqual(result.rounding, [{ key: "a", difference: 67000 - 66666 }]);
});

test("rounding drops a transfer that becomes nothing, and says so", () => {
  const result = settle(["a", "b"], [{ payer: "a", amount: 400, sharers: ["a", "b"] }], { roundTo: 500 });
  assert.deepEqual(result.transfers, []);
  assert.deepEqual(result.rounding, [{ key: "a", difference: -200 }]);
});
