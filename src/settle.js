// Who owes whom, in whole rupiah. Pure functions, no DOM.

/**
 * keys: everybody; expenses: { payer, amount, sharers }; payments, money already sent: { from, to, amount, rounding }.
 * `rounding` is the part of a payment that only made it a round number. It is a
 * gift between those two and owes nothing back.
 * Gives { total, balances: [{ key, paid, share, left }], transfers: [{ from, to, amount, exact }], rounding }.
 */
export function settle(keys, expenses, { roundTo = 0, payments = [] } = {}) {
  const balances = new Map(keys.map((key) => [key, { key, paid: 0, share: 0, left: 0 }]));
  let total = 0;
  let turn = 0; // who gets the next odd rupiah
  for (const { payer, amount, sharers } of expenses) {
    total += amount;
    balances.get(payer).paid += amount;
    const each = Math.floor(amount / sharers.length);
    const odd = amount - each * sharers.length;
    sharers.forEach((key, index) => {
      const place = (index - (turn % sharers.length) + sharers.length) % sharers.length;
      balances.get(key).share += each + (place < odd ? 1 : 0);
    });
    turn += odd;
  }
  const list = [...balances.values()];
  for (const balance of list) balance.left = balance.paid - balance.share;
  const round = (amount) => (roundTo ? Math.round(amount / roundTo) * roundTo : amount);
  const { open, gifts } = takeOff(payments, balances, list, round);
  // While rounding, a rest of less than one step is not worth another transfer.
  const transfers = open.map(({ from, to, amount, isRest }) => ({ from, to, exact: amount, amount: isRest && amount < roundTo ? 0 : round(amount) }));
  if (!roundTo) return { total, balances: list, transfers, rounding: [] };
  return {
    total, balances: list, isChanged: transfers.some(({ amount, exact }) => amount !== exact), transfers: transfers.filter(({ amount }) => amount > 0),
    rounding: compareReceived([...gifts, ...transfers.map(({ to, amount, exact }) => ({ to, difference: amount - exact }))]),
  };
}

// Take the payments off one by one. One that fits a transfer makes only that
// transfer smaller, so what the others were told stays true. Any other payment
// (too much, or to somebody else) is settled again.
function takeOff(payments, balances, list, round) {
  const gifts = [];
  let open = findTransfers(list);
  for (const { from, to, amount, rounding } of payments) {
    const row = open.find((transfer) => transfer.from === from && transfer.to === to);
    const gift = rounding ?? (row && round(row.amount) === amount ? amount - row.amount : 0);
    const counted = amount - gift;
    gifts.push({ to, difference: gift });
    balances.get(from).left += counted;
    balances.get(to).left -= counted;
    if (row && row.amount >= counted) {
      row.amount -= counted;
      row.isRest = true;
      open = open.filter((transfer) => transfer.amount > 0);
    } else open = findTransfers(list).map((transfer) => ({ ...transfer, isRest: true }));
  }
  return { open, gifts };
}

// Pairs that fit exactly first, then the largest debt to the largest credit.
function findTransfers(balances) {
  const debts = [];
  const credits = [];
  for (const { key, left } of balances) {
    if (left < 0) debts.push({ key, left: -left });
    if (left > 0) credits.push({ key, left });
  }
  const transfers = [];
  const move = (debt, credit) => {
    const amount = Math.min(debt.left, credit.left);
    debt.left -= amount;
    credit.left -= amount;
    transfers.push({ from: debt.key, to: credit.key, amount });
  };
  const largest = (list) => list.reduce((best, entry) => (entry.left > (best?.left ?? 0) ? entry : best), null);
  while (true) {
    let debt = null;
    let credit = null;
    for (const candidate of debts) {
      if (candidate.left > 0) credit = credits.find(({ left }) => left === candidate.left);
      if (credit) {
        debt = candidate;
        break;
      }
    }
    debt ??= largest(debts);
    credit ??= largest(credits);
    if (!debt || !credit) break;
    move(debt, credit);
  }
  // Keep the transfers to one person together.
  const order = new Map(balances.map(({ key }, index) => [key, index]));
  return transfers.sort((a, b) => order.get(a.to) - order.get(b.to) || order.get(a.from) - order.get(b.from));
}

function compareReceived(changes) {
  const differences = new Map();
  for (const { to, difference } of changes) differences.set(to, (differences.get(to) ?? 0) + difference);
  return [...differences].filter(([, difference]) => difference !== 0).map(([key, difference]) => ({ key, difference }));
}
