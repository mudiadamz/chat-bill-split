// Is this piece of a line money that one friend sent to another? Pure: words in,
// who sent it to whom out. What stays open is asked by the reader, never guessed.
import { cleanWord, isFiller, isKnownWord, isShortOfKnown, mayBeName, split, takeNames } from "./names.js";
import { ITEM_WORDS, JOINERS, ME, TITLES } from "./words.js";

const SEND = /^(?:tf|trf|trfin|trsfr|trnsfr|transfr|setor|nyetor|tfin|ngetf|transfer|transferin|tranfer|trasfer|transper|tranfser|nransfer|mentransfer|balikin|mbalikin|balikkan|ngebalikin|kembaliin|kembalikan|ngembaliin|mengembalikan)$/;
// These are also said of things ("bayar parkir"), so they need a person right behind them.
const GIVE = /^(?:bayar|byr|membayar|mbayar|bayarkan|ngebayar|kasih|kasi|ngasih|ngasi|kirim|kirimin|ngirim|ngirimin|ganti|gantiin|ngeganti|ngegantiin|lunasin|ngelunasin|melunasi|lunas|cicil|nyicil)$/;
const SENT_BY = /^di(?:tf|trf|transfer|balik|kembali|kirim|ganti|setor|lunas|kasih)(?:in|kan|i)?$/;
const PAID_BY = /^dibayar$/;
const GET = /^(?:terima|nerima|nrima|trima|menerima|diterima|keterima)$/;
const GET_FROM = /^(?:dapet|dapat|dpt)$/;
const ARRIVE = /^masuk$/;
const DONE = /^(?:udah|udahh+|sudah|udh|dah|dh|sdh|uda|telah|barusan|barusn|tadi|td|kemarin|kmrn|semalem|semalam|abis|habis|berhasil|selesai|done|kelar|beres|sukses|bukti)$/;
const NOT_YET = /^(?:belum|blm|belom|blom|blum|nanti|ntar|nnti|mau|akan|bakal|bakalan|besok|bsk|tolong|tlg|tlong|mohon|minta|harus|harusnya|kudu|mesti|wajib|jangan|jgn|gagal|batal|gajadi|kalo|kalau|klo|kl|tinggal|bisa|boleh|silakan|silahkan|yuk|ayo|rencana|rencananya|lupa|mending|coba|ga|gak|nggak|ngga|enggak|engga|tidak|tdk|segera|otw|pengen|niat|bentar)$/;
const UNSURE = /^(?:kayaknya|kyknya|keknya|kayanya|mungkin|kira|kirakira|sekitar|sktr|katanya|siapa|kapan|apakah|apa|titip|nitip)$/;
const TO = /^(?:ke|kpd|kepada)$/;
const FROM = /^(?:dari|dr|dri)$/;
const WITH = /^(?:sama|ama|sm|dgn|dengan|bareng|oleh)$/;
const NOT_ONE = /^(?:tanpa|kecuali|selain|minus|tnp)$/;
const FOR = /^(?:buat|untuk|utk|bwt|punya|bagi|wakil|mewakili)$/;
const CHANNEL = /^(?:bank|bca|bri|bni|mandiri|bsi|cimb|jago|seabank|dana|ovo|gopay|shopeepay|spay|linkaja|qris|rek|rekening|norek|no|nomor|an|atas|nama|via|lewat|pake|pakai|mbanking|atm|akun|\d+)$/;
const NEUTRAL = /^(?:uang|duit|utang|utangku|utangnya|hutang|hutangnya|patungan|patungannya|iuran|bagian|bagianku|bagiannya|bagianmu|sisa|sisanya|kurangan|kurangannya|kurangnya|transferan|balik|kembali|lunas|full|pagi|siang|sore|malam|malem|bos|boss|bosku|min|gan|sob|cuy|coy|beb|say|makasih|langsung|cash|tunai|sebesar|senilai|sejumlah)$/;
const NOT_FRIENDS = /^(?:refund|cashback|diskon|discount|disc|potongan|voucher|kembalian|kembaliannya|utangin)$/;

const ARROW = /\s*(?:→|➡\ufe0f?|⇒|[-=]+>)\s*/g;
const MONEY = "¤";

const isVerb = (word) => [SEND, GIVE, SENT_BY, PAID_BY, GET, GET_FROM].some((verb) => verb.test(word));
/** A word that says something about sending money, or about the bank it went through. */
export const isPaymentWord = (word) => isOwnWord(word);
const isOwnWord = (word) => isVerb(word) || [DONE, NOT_YET, UNSURE, TO, FROM, WITH, FOR, CHANNEL, NEUTRAL, NOT_FRIENDS].some((words) => words.test(word));
/** Whether a label such as "Dodi udah transfer ke Andi:" is about sending. */
export const isAboutSending = (text, { isGiving = false } = {}) => split(withArrows(text)).some((token) => [SEND, SENT_BY, GET, ...(isGiving ? [GIVE] : [])].some((verb) => verb.test(cleanWord(token)))) || new RegExp(ARROW).test(text)
  || /(?:^|\s)(?:udah|sudah|udh|dah|dh|sdh|uda)\s+masuk(?![\p{L}])/iu.test(text);
const mayBeNickname = (token) => mayBeName(token) && !isOwnWord(cleanWord(token));

/**
 * null when it is not about money between friends, else
 * { status: "done" | "open" | "plan", verb, from: [names], to: [names], isMixed, isUnclear }.
 * isMixed: a friend and a thing in one sentence. isUnclear: which way is not certain.
 */
export function parsePayment(before, after, known) {
  const hasArrow = new RegExp(ARROW).test(`${before} ${after}`);
  const tokens = [...ownSentence(withArrows(before), known), MONEY, ...split(withArrows(after))]
    .filter((token, index, all) => !/^kasih$/i.test(token) || !/^terima$/i.test(all[index - 1] ?? ""));
  const words = tokens.map(cleanWord);
  tokens.forEach((token, index) => { if (token === MONEY) words[index] = MONEY; });
  if (words.some((word) => NOT_FRIENDS.test(word) || NOT_ONE.test(word))) return null; // "tanpa Rina" is only said of an expense
  const money = tokens.indexOf(MONEY);
  const { at, kind } = findVerb(tokens, words, known);
  const people = findPeople(tokens, words, { at, kind, known });
  const isPerson = new Set(people.flatMap(({ start, end }) => Array.from({ length: end - start }, (_, index) => start + index)));
  const purpose = people.some(({ role }) => role === "to") ? words.findIndex((word) => FOR.test(word)) : -1; // "ke Andi buat makan"
  const thing = hasThing(tokens, words.map((word, index) => (purpose >= 0 && index > purpose ? "" : word)), { at, money, isPerson });
  const status = readStatus(words, at, `${before} ${after}`);
  const by = (role) => people.filter((person) => person.role === role).map(({ raw }) => raw);
  const explicitTo = by("to");
  const explicitFrom = by("from");
  const front = people.filter(({ role, start }) => role === "" && at >= 0 && start < at);
  const back = people.filter(({ role, start }) => role === "" && (at < 0 || start > at));
  const raws = (list) => list.map(({ raw }) => raw);
  const result = { status, verb: at < 0 ? "" : words[at], from: explicitFrom, to: explicitTo, isMixed: false, isUnclear: false };
  const others = by("other");

  if (kind === null) { // "Dodi → Andi 50rb", "50rb dari Dodi ke Andi", "50rb dari Dodi"
    if (thing || others.length > 0 || explicitTo.length + explicitFrom.length === 0) return null;
    if (explicitTo.length === 0) return back.length > 0 ? null : result;
    if (explicitFrom.length === 0) result.from = raws(back);
    const isOdd = !hasArrow && words.some((word, index) => index < money && !isPerson.has(index) && /\p{L}{2}/u.test(word) && !isKnownWord(word) && !isOwnWord(word) && !isFiller(word));
    return result.from.length > 0 ? { ...result, status: isOdd && status === "done" ? "open" : status } : null;
  }
  if (words.some((word, index) => index !== at && /^di(?:bayar|talang|beli|cover)(?:in|kan|i)?$/.test(word)) && kind !== "give") return null; // the payer is named
  if (kind === "paid-off") {
    if (front.length === 0 || thing || status === "plan" || explicitTo.length + back.length > 0) return null;
    return { ...result, status: status === "open" && !/\?/.test(after) ? "done" : status, from: raws(front) };
  }
  if (kind === "send" || kind === "give") {
    const lastDone = words.findLastIndex((word, index) => index < at && DONE.test(word));
    const agent = lastDone >= 0 && front.length > 1 ? front.filter(({ start }) => start > lastDone) : []; // "Andi udah gue tf"
    const isMeLast = front.length > 1 && ME.has(cleanWord(front.at(-1).raw));
    const doer = agent.length > 0 ? agent : isMeLast ? front.slice(-1) : front;
    result.from = [...explicitFrom, ...raws(doer)];
    result.to = [...explicitTo, ...raws(front.filter((person) => !doer.includes(person)))];
    if (kind === "give") {
      if (result.to.length === 0) result.to = raws(back.filter(({ start }) => start < money && isRightBehind(words, at, start)));
      if (result.to.length === 0) return null;
      if (thing) return { ...result, isMixed: true };
    } else if (result.to.length === 0) {
      result.to = raws(back.filter(({ start }) => !thing || isRightBehind(words, at, start)));
      result.isLoose = result.from.length === 0; // "udah transfer ya Budi": to Budi, or by Budi?
    }
    else if (result.from.length === 0) result.from = raws(back);
    else others.push(...raws(back));
    if (result.to.length === 0 && thing) return null;
    if (people.length === 0 && status === "open") return null;
  }
  if (kind === "passive") {
    const agent = [...explicitFrom, ...others.splice(0)];
    if (thing && explicitTo.length === 0) return null;
    if (words[at] === "dibayar" && explicitTo.length === 0 && (front.length === 0 || agent.length + back.length === 0)) return null;
    result.from = [...agent, ...raws(back)];
    if (explicitTo.length > 0) result.from.push(...raws(front));
    else result.to = raws(front);
    if (thing && result.from.length + front.length === 0) return { ...result, isMixed: true };
    result.isUnclear = result.to.length === 0 && result.from.length === 1; // sent by Andi, or to Andi?
  }
  if (kind === "get") {
    if (thing && explicitFrom.length === 0) return null;
    if (ARRIVE.test(words[at])) result.from = [...explicitFrom, ...raws(front)];
    else result.to = [...explicitTo, ...raws(front)];
    if (/^diterima$/.test(words[at])) result.to.push(...raws(back));
    else if (result.from.length === 0 && back.length > 0) Object.assign(result, { from: raws(back), isUnclear: true });
    else others.push(...raws(back));
  }
  if (others.length > 0) {
    if (result.to.length === 0) return { ...result, maybeTo: others };
    return { ...result, isMixed: true };
  }
  return result;
}

const withArrows = (text) => text.replace(ARROW, " ke ");

// "Siap bro, udah tf": only the part next to the amount, but keep names in front of a comma.
function ownSentence(before, known) {
  const chunks = before.split(/[,;]/);
  const isOnlyNames = (chunk) => {
    const tokens = split(chunk);
    return tokens.length > 0 && takeNames(tokens, known).used === tokens.length;
  };
  const own = chunks.findLastIndex((chunk) => split(chunk).some((token) => !isFiller(token) && (isVerb(cleanWord(token)) || TO.test(cleanWord(token)))));
  const start = own < 0 ? chunks.length - 1 : own;
  return chunks.flatMap((chunk, index) => (index >= start || isOnlyNames(chunk) ? split(chunk) : []));
}

function findVerb(tokens, words, known) {
  const isAfterDone = (index) => DONE.test(words[index - 1] ?? "");
  const kindOf = (word, index) => {
    if (SEND.test(word)) return "send";
    if (SENT_BY.test(word) || PAID_BY.test(word)) return "passive";
    if (GET.test(word) || (ARRIVE.test(word) && isAfterDone(index))) return "get";
    if (GET_FROM.test(word) && words.some((other, place) => FROM.test(other) && takeNames(tokens.slice(place + 1), known).used > 0)) return "get";
    return GIVE.test(word) ? "give" : null;
  };
  const found = words.map((word, at) => ({ at, kind: kindOf(word, at) })).filter(({ kind }) => kind);
  const best = found.find(({ kind }) => kind !== "give") ?? found[0];
  const paidOff = words.indexOf("lunas");
  if (paidOff >= 0 && (!best || best.at === paidOff) && takeNames(tokens.slice(paidOff + 1), known).used === 0 && !words.some((word) => TO.test(word))) return { at: paidOff, kind: "paid-off" }; // "Dodi 50rb lunas"
  if (best) return best;
  const finished = words.findIndex((word) => /^(?:done|beres|kelar)$/.test(word)); // "done ya 100rb"
  return finished >= 0 ? { at: finished, kind: "send" } : { at: -1, kind: null };
}

// Everybody named, with the small word in front that says which side they are on.
function findPeople(tokens, words, { at, kind, known }) {
  const people = [];
  for (let index = 0; index < tokens.length;) {
    if (index === at || words[index] === MONEY || !words[index]) {
      index++;
      continue;
    }
    const marker = markerBefore(words, index);
    const [raw] = takeNames(tokens.slice(index), known).names;
    let length = raw ? raw.split(" ").length : 0;
    if (!length && mayBeNickname(tokens[index]) && isNicknamePlace(tokens, words, index, { at, kind, marker, known })) length = 1;
    if (!length) {
      index++;
      continue;
    }
    const last = people.at(-1);
    const isJoined = last && index > last.end - 1 && words.slice(last.end, index).every((word) => word === "" || JOINERS.has(word)) && index > last.end;
    let role = "";
    if (TO.test(marker)) role = "to";
    else if (FROM.test(marker)) role = "from";
    else if (isJoined) role = last.role;
    else if (FOR.test(marker) || WITH.test(marker)) role = "other";
    people.push({ raw: tokens.slice(index, index + length).join(" "), start: index, end: index + length, role });
    index += length;
  }
  return people;
}

function markerBefore(words, index) {
  let place = index - 1;
  while (place >= 0 && (CHANNEL.test(words[place]) || /^(?:ya|si|uang|duit|rekeningnya)$/.test(words[place]))) place--;
  return words[place] ?? "";
}

// A nickname nobody has a list of: in front of the verb, or where only a person can stand.
function isNicknamePlace(tokens, words, index, { at, kind, marker, known }) {
  if (kind === null) return false;
  const isShort = isShortOfKnown(tokens[index], known);
  const isWritten = /^\p{Lu}/u.test(tokens[index]) || isShort;
  if (TO.test(marker) || FROM.test(marker)) return kind !== "give" || isWritten;
  if (index < at) return words.slice(0, index).every((word) => !word || DONE.test(word) || (isShort && word === MONEY)) && words.slice(index + 1, at).every((word) => !word || isFiller(word) || DONE.test(word) || NOT_YET.test(word));
  return kind === "send" && isWritten && isRightBehind(words, at, index);
}

const isRightBehind = (words, at, index) => words.slice(at + 1, index).every((word) => !word || isFiller(word) || TO.test(word) || NEUTRAL.test(word) || CHANNEL.test(word) || DONE.test(word));

// "transfer villa": a known thing anywhere, or an unknown word between the verb and the amount.
function hasThing(tokens, words, { at, money, isPerson }) {
  return words.some((word, index) => {
    if (!word || index === at || index === money || isPerson.has(index) || isOwnWord(word)) return false;
    if (ITEM_WORDS.has(word)) return true;
    return at >= 0 && index > at && index < money && !isKnownWord(word) && !TITLES.has(word) && !isFiller(word) && /\p{L}{2}/u.test(word);
  });
}

function readStatus(words, at, text) {
  const isAsking = /\?/.test(text) || words.some((word) => UNSURE.test(word));
  const end = at < 0 ? words.length : at;
  const done = words.findLastIndex((word, index) => index < end && DONE.test(word));
  const isWaiting = words.slice(0, end).some((word, index) => NOT_YET.test(word) && (index > done || /^(?:kalo|kalau|klo|kl|jangan|jgn|belum|blm|belom|blom)$/.test(word)));
  if (isWaiting) return "plan";
  if (done >= 0) return isAsking ? "open" : "done";
  if (words.some((word) => NOT_YET.test(word))) return "plan";
  return words.some((word) => DONE.test(word)) && !isAsking ? "done" : "open";
}

const HEADING = /^\s*(?:(?:list|daftar|rekap|catatan|ini)\s+)*((?:yang|yg)\s+)?(?:(udah|sudah|udh|dah|sdh|uda|belum|blm|belom|tinggal|nanti|tolong|mau)\s+)?(?:pada\s+)?(?:(?:di)?(?:transfer|tf|trf)(?:an|in)?|(?:uang|transferan)\s+masuk|(?:di)?bayar(?=\s+ke\s))(?:\s+masuk)?(?:\s+(?:ke|kpd)\s+([^:]{2,24}?))?\s*(:|$)\s*([^]*)$/iu;

const UNPAID_HEADING = /^\s*((?:yang|yg)\s+)?(?:belum|blm|belom|blom)\s+(?:bayar|lunas)\s*(:|$)\s*([^]*)$/iu;

/** "Yang udah transfer:" above a list: { status, to, isPeople, rest }, or null. */
export function readPaymentHeading(text) {
  const unpaid = UNPAID_HEADING.exec(text);
  if (unpaid && (unpaid[1] || unpaid[2])) return { status: "plan", to: null, isPeople: true, rest: unpaid[3] };
  const match = HEADING.exec(text);
  if (!match || (match[4] !== ":" && !match[1])) return null;
  const word = (match[2] ?? "").toLowerCase();
  const status = NOT_YET.test(word) ? "plan" : word || /masuk/i.test(text.split(":")[0]) ? "done" : "open";
  return { status, to: match[3]?.trim() ?? null, isPeople: Boolean(match[1]) || /masuk/i.test(text.split(":")[0]), rest: match[5] };
}

/** A line under such a heading holds nothing but names: { from: [names], to: [names] }, or null. */
export function parsePaymentRow(text, known) {
  const tokens = split(withArrows(text));
  const words = tokens.map(cleanWord);
  const people = findPeople(tokens, words, { at: -1, kind: "send", known });
  const inside = new Set(people.flatMap(({ start, end }) => Array.from({ length: end - start }, (_, index) => start + index)));
  const isRest = words.every((word, index) => inside.has(index) || !word || isFiller(word) || (isOwnWord(word) && !NOT_YET.test(word)) || JOINERS.has(word));
  if (!isRest || people.length === 0) return null;
  const pick = (role) => people.filter((person) => person.role === role).map(({ raw }) => raw);
  return { from: [...pick("from"), ...pick("")], to: pick("to"), isFromSaid: pick("from").length > 0 };
}
