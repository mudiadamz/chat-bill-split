// Amounts in one line of a note. The words are read by the modules from
// chat-receipt; here is only what is different in a note about money: a bare
// "35.000" or "180000" is an amount too.
import { findAmounts } from "./chat-receipt/amounts.js";
import { digitsForWords } from "./chat-receipt/number-words.js";
import { hideDates } from "./plain-numbers.js";

const HAS_BIG_WORD = /(?:^|[^\p{L}])(?:ribu|juta|ratus|puluh|seribu|sejuta|sepuluh|seratus)(?![\p{L}])/iu;
const BARE = /(^|[^\p{L}\p{N}.,/:@#+-])([0-9][0-9.,]*)(?![\p{L}\p{N}/:%]|[-+][0-9])/gu;
export const COUNTED = /^\s{0,2}(?:orang|org|pcs|pc|unit|buah|biji|lembar|butir|ekor|kali|km|kg|kilo|ons|gram|gr|liter|ltr|ml|malam|hari|jam|menit|porsi|bungkus|botol|kotak|box|dus|pak|ikat|sak|karung|tiket|kamar|x\s*[0-9@]|tahun|bulan|galon|gelas|cup|tusuk|potong|loyang|mobil|motor)(?![\p{L}\p{N}])/iu;

export const withDigits = (line) => (HAS_BIG_WORD.test(line) ? digitsForWords(line) : line);

/** [{ start, end, value, options }]. value is null when a person has to say it. */
export function findMoney(text) {
  const found = findAmounts(text).map(readChecked).map((amount) => withRange(text, amount));
  const withoutDates = hideDates(text);
  for (const match of text.matchAll(BARE)) {
    const start = match.index + match[1].length;
    const raw = match[2].replace(/[.,]+$/, "");
    const end = start + raw.length;
    if (withoutDates[start] === "\0") continue;
    if (found.some((other) => start < other.end && other.start < end)) continue;
    const bare = readBare(raw, text.slice(end), text.slice(0, start));
    if (bare) found.push({ start, end, ...bare });
  }
  found.sort((a, b) => a.start - b.start);
  return joinPieces(text, found);
}

function readChecked({ start, end, value, text, checks }) {
  const unclear = checks.filter((check) => check !== "unclear_k");
  if (unclear.length === 0) return { start, end, value, options: [] };
  const digits = Number(text.replace(/[^0-9,]/g, "").replace(",", "."));
  let options = value ? [value] : [];
  if (unclear.includes("below_1000")) options = value ? [value * 1000, value] : [];
  if (unclear.includes("unclear_unit")) options = digits ? [digits * 1_000_000] : [];
  if (unclear.includes("unclear_number")) options = /^\D*[1-9]\d{0,2}[.,]\d{3}\s*(?:rb|ribu|k)/i.test(text) ? [readDigits(text) * 1000, readDigits(text)] : [];
  return { start, end, value: null, options: options.filter((option) => Number.isInteger(option) && option > 0), checks: unclear };
}

// "10-20rb": the ten belongs to it.
function withRange(text, amount) {
  const match = amount.checks?.includes("dash_or_range") && /([1-9][0-9]{0,2})\s*(?:[-–—~]|sampai|s\/d)\s*$/i.exec(text.slice(0, amount.start));
  if (!match) return amount;
  return { ...amount, start: match.index, options: [Number(match[1]) * 1000, ...amount.options] };
}

const readDigits = (text) => Number(text.replace(/\D/g, ""));

function readBare(raw, after, before) {
  const value = readDigits(raw);
  if (/^[1-9][0-9]{0,2}(?:\.[0-9]{3})+$/.test(raw)) return COUNTED.test(after) ? { value: null, options: [value] } : { value, options: [] };
  if (/^[1-9][0-9]{0,2}(?:,[0-9]{3})+$/.test(raw)) return { value: null, options: [value] };
  if (!/^[1-9][0-9]*$/.test(raw)) return null;
  if (COUNTED.test(after)) return null;
  if (raw.length > 9 || (raw.length > 3 && value % 100 !== 0 && value > 9999)) return null; // a phone or an account number
  if (/^(?:19|20)[0-9]{2}$/.test(raw)) return { value: null, options: [value] }; // a year?
  if (value >= 1000) return value % 50 === 0 ? { value, options: [] } : { value: null, options: [value] };
  // "ayam 180" at the end of a piece is money, "kamar 2 180rb" is not.
  const isLast = /^\s*(?:$|[,;)(]|ya\b|dibayar|tanpa|buat|dan\b)/i.test(after);
  if (!isLast || !/\p{L}/u.test(before) || value < 5) return null;
  return { value: null, options: value >= 100 ? [value * 1000, value] : [value * 1000], isWeak: true };
}

// "10 - 20rb", "1jt 200rb", "2 x 90rb" and "3 x 15rb = 45rb" are one amount each.
function joinPieces(text, found) {
  const joined = [];
  for (const amount of found) {
    const last = joined.at(-1);
    const between = last ? text.slice(last.end, amount.start) : null;
    if (last && /^\s*(?:=|jadi|total|totalnya|pp)\s*$/i.test(between) && !last.isTotal) {
      const isProduct = last.product === amount.value && amount.value;
      const options = [...new Set([amount.value, ...last.options].filter(Boolean))];
      joined[joined.length - 1] = { start: last.start, end: amount.end, value: isProduct ? amount.value : null, options: isProduct ? [] : options, isTotal: true };
      continue;
    }
    if (last && /^[ \t]{1,3}$/.test(between)) {
      const values = [last.value ?? last.options[0], amount.value ?? amount.options[0]];
      const options = values.every(Boolean) ? [values[0] + values[1]] : [];
      joined[joined.length - 1] = { start: last.start, end: amount.end, value: null, options };
      continue;
    }
    if (last && /^\s*(?:-|–|—|~|s\/d|sampai)\s*$/.test(between)) {
      joined[joined.length - 1] = { start: last.start, end: amount.end, value: null, options: [last, amount].flatMap(({ value, options }) => value ?? options) };
      continue;
    }
    joined.push(withQuantity(text, amount));
  }
  return joined;
}

function withQuantity(text, amount) {
  const before = /(?:^|[^\p{N}.,])([1-9][0-9]{0,2})[ \t]*(?:\p{L}{2,8}[ \t]*)?(?:x|×|\*|@)[ \t]*(?:@[ \t]*)?$/iu.exec(text.slice(0, amount.start));
  const after = /^[ \t]*(?:x|×|\*)[ \t]*([1-9][0-9]{0,2})(?![\p{L}\p{N}.,])/iu.exec(text.slice(amount.end));
  const count = Number((before ?? after)?.[1]);
  const price = amount.value ?? amount.options[0];
  if (count && price) {
    const start = before ? amount.start - (before[0].length - before[0].search(/[1-9]/)) : amount.start;
    return { start, end: amount.end + (before ? 0 : after[0].length), value: null, options: [count * price, price], product: count * price };
  }
  if (/@[ \t]*$/.test(text.slice(0, amount.start)) && price) return { ...amount, value: null, options: [price] };
  const each = /^[ \t]*(?:\/|per|se|masing)[ \t-]*(?:orang|org|kepala|masing|pax)(?:nya)?(?![\p{L}])/iu.exec(text.slice(amount.end));
  if (each && price) return { ...amount, end: amount.end + each[0].length, value: null, options: [price], each: price };
  return amount;
}
