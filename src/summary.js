// What the group gets: the same data for the page, the text and the picture. No DOM.
import { ADDRESS } from "./address.js";
import { formatRupiah } from "./rupiah.js";
import { settle } from "./settle.js";

export const ROUND_TO = 500;

export function summarize({ people, expenses, payments = [], isComplete }, { isRounded = false } = {}) {
  const nameOf = new Map(people.map(({ key, name }) => [key, name]));
  const counted = expenses.filter((expense) => expense.isCounted);
  const hasExpenses = counted.length > 0; // without one, a payment would only look like a debt
  const sent = payments.filter((payment) => payment.isCounted);
  const { total, balances, transfers, rounding, isChanged = false } = settle(people.map(({ key }) => key), counted, { roundTo: isRounded ? ROUND_TO : 0, payments: hasExpenses ? sent : [] });
  const sumOf = (side, key) => sent.filter((payment) => payment[side] === key).reduce((sum, { amount }) => sum + amount, 0);
  const describe = ({ key, id, from, to, fromName, toName, amount, isTicked, reason }) => ({
    key, id, amount, isTicked, reason, fromKey: from, toKey: to, from: nameOf.get(from) ?? fromName, to: nameOf.get(to) ?? toName,
  });
  const payers = balances.filter(({ paid }) => paid > 0).map(({ key, paid }) => ({
    name: nameOf.get(key), paid,
    items: counted.filter(({ payer }) => payer === key).map(({ item, amount, sharers }) => ({ item, amount, note: describeSharers(sharers, people) })),
  }));
  return {
    total, isComplete, isRounded: isChanged, payers,
    count: people.length,
    balances: balances.map((balance) => ({ ...balance, name: nameOf.get(balance.key), sent: sumOf("from", balance.key), got: sumOf("to", balance.key) })),
    transfers: transfers.map(({ from, to, amount, exact }) => ({ from: nameOf.get(from), to: nameOf.get(to), fromKey: from, toKey: to, amount, exact })),
    sent: sent.map(describe),
    notCounted: payments.filter((payment) => !payment.isCounted).map(describe),
    isAllSent: hasExpenses && sent.length > 0 && transfers.length === 0,
    rounding: rounding.map(({ key, difference }) => ({ name: nameOf.get(key), difference })),
    isEven: balances.length > 0 && Math.max(...balances.map(({ share }) => share), 0) - Math.min(...balances.map(({ share }) => share), Infinity) <= 1,
  };
}

/** "" when everybody shares it, else "tanpa Rina" or "buat Andi, Budi". */
export function describeSharers(sharers, people) {
  if (sharers.length === people.length) return "";
  const names = (list) => list.map(({ name }) => name).join(", ");
  const missing = people.filter(({ key }) => !sharers.includes(key));
  return missing.length < sharers.length ? `tanpa ${names(missing)}` : `buat ${names(people.filter(({ key }) => sharers.includes(key)))}`;
}

const itemText = ({ item, amount, note }) => `${item || "patungan"} ${formatRupiah(amount)}${note ? ` (${note})` : ""}`;

const transferText = ({ from, to, amount }) => `${from} → ${to} ${formatRupiah(amount)}`;

/**
 * The message for the group, with WhatsApp's own marks for bold and italic. Once
 * somebody has sent money it is a status, so what is left comes first.
 */
export function groupText(summary, { hasAddress = true } = {}) {
  const title = `*Patungan kita: ${formatRupiah(summary.total)}* (${summary.count} orang)`;
  const parts = summary.sent.length > 0
    ? [title, openText(summary, "Tinggal transfer:"), sentText(summary), payersText(summary, "Yang bayar duluan:"), sharesText(summary)]
    : [title, payersText(summary, "Yang sudah bayar duluan:"), sharesText(summary), openText(summary, "Biar pas, tinggal transfer:")];
  if (summary.transfers.length > 0) parts.push("Santai aja, sesempatnya ya. Kalau ada yang keliru, bilang aja 🙏");
  if (!summary.isComplete) parts.push("Catatan: ini belum lengkap, masih ada yang perlu dicek.");
  if (hasAddress) parts.push(`Dihitung di ${ADDRESS}`);
  return parts.filter(Boolean).join("\n\n");
}

function payersText({ payers }, title) {
  const lines = payers.map(({ name, paid, items }) => (items.length === 1 && !items[0].item && !items[0].note ? `• ${name}: ${formatRupiah(paid)}` : `• ${name}: ${items.map(itemText).join(", ")}`));
  return [title, ...lines].join("\n");
}

function sharesText({ isEven, balances }) {
  const lines = isEven ? [`${formatRupiah(balances[0].share)} per orang`] : balances.map(({ name, share }) => `• ${name}: ${formatRupiah(share)}`);
  return ["Bagian masing-masing:", ...lines].join("\n");
}

function openText({ transfers, isAllSent, isComplete, isRounded }, title) {
  if (transfers.length > 0) return [title, ...transfers.map((transfer) => `*${transferText(transfer)}*`), ...(isRounded ? [`(dibulatkan ke ${formatRupiah(ROUND_TO)} terdekat)`] : [])].join("\n");
  if (!isAllSent) return "Semua sudah pas, tidak ada yang perlu transfer 🎉";
  return isComplete ? "*Semua sudah lunas* 🎉 Makasih ya, semuanya!" : "Belum ada lagi yang perlu ditransfer.";
}

const sentText = ({ sent }) => ["Sudah ditransfer:", ...sent.map((payment) => `✅ ${transferText(payment)}`)].join("\n");

/** What rounding does, for the page: "Andi terima Rp 334 lebih banyak". */
export function roundingText({ rounding, isRounded }) {
  if (!isRounded && rounding.length === 0) return "Semua transfer sudah kelipatan Rp 500, jadi tidak ada yang berubah.";
  if (rounding.length === 0) return "Tiap transfer dibulatkan ke Rp 500 terdekat. Yang diterima tiap orang tetap sama.";
  const parts = rounding.map(({ name, difference }) => `${name} terima ${formatRupiah(Math.abs(difference))} lebih ${difference > 0 ? "banyak" : "sedikit"}`);
  return `Tiap transfer dibulatkan ke Rp 500 terdekat. Jadinya ${parts.join(", ")}.`;
}
