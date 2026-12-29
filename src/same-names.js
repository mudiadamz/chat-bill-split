// Two people with one first name: "Budi A" and "Budi B", "Budi RT1" and "Budi RT2",
// "Budi Santoso" and "Budi Hartono". The whole note is looked at first, because one
// line alone does not say whether "Santoso" is a person or a thing. What is certain
// is a person, what is not is asked once for each first name.
import { LIST, PHONE, SENDER, splitLines, STAMP, withoutBullet } from "./chat-line.js";
import { digitsForWords } from "./chat-receipt/number-words.js";
import { SLANG, UNITS } from "./chat-receipt/amounts.js";
import { COUNTED, findMoney } from "./money.js";
import { cleanWord, isKnownWord, joinTag, mayBeName, readName } from "./names.js";
import { hideDates } from "./plain-numbers.js";
import { isPaymentWord } from "./read-payment.js";
import { COMMON_NAMES, FILLERS, ITEM_WORDS, JOINERS, TITLES, VERBS } from "./words.js";

const list = (text) => new Set(text.trim().split(/\s+/));
// In brackets behind a name these say which Budi it is. Without brackets they may be a thing that was paid.
const PLACES = list(`
  kantor rumah kampus sekolah kuliah kerja kerjaan sd smp sma smk gereja masjid komplek kompleks perumahan gang tetangga sepupu saudara keponakan ipar gym
  lama kecil besar gede kurus gendut gemuk tinggi pendek tua muda senior junior sr jr cowok cewek marketing sales hrd hr finance it gudang toko bengkel pabrik desa kota
`);
// Behind a name these are what somebody does or pays, never a surname. Used here only.
const NOT_A_SURNAME = list(`
  nyusul gabung hadir telat otw setuju cancel absen pulang duluan bayarnya katanya makasih pergi naik isi ngisi nyari cari masak ngutang nagih tagih bon diskon
  dp pelunasan cicilan deposit budget estimasi rencana voucher cat paku tali semen sabun sampo shampoo sandal payung helm baterai kabel lem korek kayu bambu ember
  sikat odol handuk selimut bantal kasur masker topi jaket sepatu tas buku pulpen kertas amplop undangan karpet terpalnya lakbannya cuci servis service tambal oli ban
  kemaren ternyata akhirnya rupanya terakhir pertama perak ribuan jutaan setengah seribu sejuta sepuluh sebelas belas puluh ratus seratus selusin lusin
`);
const NUMBER_WORDS = list("satu dua tiga empat lima enam tujuh delapan sembilan");
const NO_PRICE = /^\s*(?:rb|ribu|k|jt|juta|ratus|puluh|belas|perak|rupiah|x|×|\*|@|%|\/|\+|[-–—~]\s*\d|sampai|s\/d)(?![\p{L}])/iu;
const PLACE_NUMBER = /^\s*((?:rt|rw|blok|gang|gg|lantai|lt|kelas)(?:[\s./-]*(?:0?\d{1,2}|\p{L}))(?![\p{L}\p{N}])(?:[\s/]*rw[\s./-]*0?\d{1,2}(?![\p{L}\p{N}]))?)/iu;
const LETTER_NUMBER = /^\s+(\p{L}{1,2})(\d{1,2})(?![\p{L}\p{N}])/u;
const LETTER = /^(?:\s+|[-_.])(\p{L})(?![\p{L}\p{N}'’])\.?/u;
const NUMBER = /^(\s*#\s*|\s+(?:no|nomor|nomer)\.?\s*|\s*)(\d{1,2})(?![\p{L}\p{N}]|[.,:]\d)/iu;
const BRACKETS = /^\s*[([“”"'‘]\s*([^()[\]“”"'’]{1,30}?)\s*[)\]“”"'’]/u;
const WHICH = /^\s+(?:(?:yang|yg|dari|dr|anak|si|di)\s+){1,2}/iu;
const WORD = /^\s+(\p{L}[\p{L}'’]*)(?![\p{L}\p{N}])/u;
const TAKES_PART = /^\s+(?:belum|blm|belom|ga|gak|nggak|ngga|tidak|tdk|ikut|ikutan|udah|sudah|udh|dan|sama)(?![\p{L}])/iu;
const PAID_BY = /(?:^|\s)(?:di(?:bayar|talang|beli|tutup|cover|pesan|pesen)(?:in|i|kan)?|oleh|by)\s+$/iu;
const SHARED_BY = /(?:^|\s)(?:buat|untuk|utk|bwt|tanpa|kecuali|selain)\s+$/iu;
const PAYS = /^\s+(?:ikut|bayar|beli)(?![\p{L}])/iu;

const isOwnWord = (word) => isKnownWord(word) || TITLES.has(word) || NOT_A_SURNAME.has(word) || isPaymentWord(word) || SLANG.has(word) || UNITS.has(word);
const isEnd = (text) => /^\s*(?:$|[,;:|&+)]|(?:rp\.?\s*)?(?:0(?![\d.,]*[1-9])|nol(?!\p{L})))/iu.test(text); // "Budi Santoso 0" paid nothing

// How far it is to the amount: nothing but a space or a colon.
function startsWithMoney(text) {
  const [amount] = findMoney(`a ${text}`);
  return Boolean(amount) && !/[\p{L}\p{N}]/u.test(text.slice(0, Math.max(amount.start - 2, 0)));
}

// "rt 02" is "RT2", "blok a" is "BLOK A".
const writePlace = (text) => text.toUpperCase().replace(/[\s./-]+/g, "").replace(/(\p{L})0+(?=\d)/gu, "$1").replace(/(.)RW/u, "$1 RW").replace(/^(GANG|BLOK|LANTAI|KELAS)/, "$1 ");

/** What stands behind a first name and may say which one it is: { tag, length, kind } or null. */
function readTag(rest) {
  const place = PLACE_NUMBER.exec(rest);
  if (place && /^[\s-]/.test(rest)) return { tag: writePlace(place[1]), length: place[0].length, kind: "clear" };
  const which = WHICH.exec(rest);
  if (which) return readWhich(which[0].length, rest.slice(which[0].length));
  const brackets = BRACKETS.exec(rest);
  if (brackets) return readBrackets(brackets);
  const both = LETTER_NUMBER.exec(rest);
  if (both && !isOwnWord(both[1].toLowerCase()) && !/^(?:x|rp|kg|km|gr|cm|ml|no)$/i.test(both[1])) return { tag: `${both[1]}${both[2]}`.toUpperCase(), length: both[0].length, kind: "clear" };
  const letter = LETTER.exec(rest);
  if (letter) return readLetter(letter, rest.slice(letter[0].length));
  const number = NUMBER.exec(rest);
  if (number) return readNumber(number, rest.slice(number[0].length));
  return readWords(rest);
}

// "Budi dari RT1" is certain, "Budi yang kantor 100rb" may be what he paid.
function readWhich(length, rest) {
  const place = PLACE_NUMBER.exec(rest);
  if (place) return { tag: writePlace(place[1]), length: length + place[0].length, kind: "clear" };
  const word = WORD.exec(` ${rest}`);
  return word && PLACES.has(cleanWord(word[1])) ? { tag: word[1], length: length + word[1].length, kind: "words", isWhole: true } : null;
}

function readBrackets([whole, inside]) {
  const found = { length: whole.length, inBrackets: true };
  const own = PLACE_NUMBER.exec(inside) ?? /^(?:\p{L}|\p{L}{1,2}\d{1,2})$/u.exec(inside);
  if (own && own[0].length === inside.length) return { ...found, tag: writePlace(inside), kind: "clear" };
  if (/^\d{1,2}$/.test(inside)) return Number(inside) === 0 ? null : { ...found, tag: inside, kind: "number" };
  const words = inside.split(/\s+/).map(cleanWord);
  if (words.length > 3 || !words.every((word) => /^\p{L}{2,}$/u.test(word))) return null;
  if (words.some((word) => PLACES.has(word))) return { ...found, tag: words.join(" "), kind: "clear" };
  if (words.length === 1 && ITEM_WORDS.has(words[0])) return { ...found, tag: words[0], kind: "thing" };
  return words.some((word) => isOwnWord(word)) ? null : { ...found, tag: words.join(" "), kind: "words", hasCapital: true };
}

function readLetter([whole, letter], after) {
  if (/^x$/i.test(letter) && /^\s*[\d@]/.test(after)) return null;
  if (PAYS.test(after) && /^[gnk]$/i.test(letter)) return null; // "Budi g ikut"
  const isSmallWord = isKnownWord(letter.toLowerCase());
  if (isSmallWord && !isEnd(after) && !startsWithMoney(after) && letter !== letter.toUpperCase()) return null; // "Budi n Sari"
  if (/^n$/i.test(letter) && COMMON_NAMES.has(cleanWord(after.trim().split(/\s+/)[0]))) return null;
  const surname = readWords(after); // "Budi M. Santoso" and "Budi M. Hartono"
  if (surname?.kind === "words" && surname.hasCapital && !/\p{Lu}{2}/u.test(surname.tag)) return { ...surname, tag: `${letter.toUpperCase()} ${surname.tag}`, length: whole.length + surname.length, kind: "words", isWhole: true };
  return { tag: letter.toUpperCase(), length: whole.length, kind: "clear" };
}

function readNumber([whole, before, digits], after) {
  if (Number(digits) === 0 || NO_PRICE.test(after) || (COUNTED.test(after) && !/^\s*(?:$|[,;:])/.test(after))) return null;
  const found = { tag: String(Number(digits)), length: whole.length };
  const next = cleanWord(after.trim().split(/\s+/)[0]);
  const isWho = /\S/.test(before) || before === "" || /^\s*:/.test(after) || startsWithMoney(after) || VERBS.has(next) || TAKES_PART.test(after);
  if (isWho) return { ...found, kind: "number" };
  return { ...found, kind: isEnd(after) ? "last number" : "count" }; // "Budi 2 ayam 100rb" may be two chickens
}

function readWords(rest) {
  const words = [];
  let length = 0;
  while (words.length < 3) {
    const match = WORD.exec(rest.slice(length));
    const word = cleanWord(match?.[1]);
    if (!match || isOwnWord(word) || !(mayBeName(word) || COMMON_NAMES.has(word))) break;
    if (NUMBER_WORDS.has(word) && !startsWithMoney(rest.slice(length + match[0].length))) break; // "lima puluh ribu"
    words.push(match[1]);
    length += match[0].length;
  }
  if (words.length === 0) return null;
  return { tag: words.join(" "), length, kind: COMMON_NAMES.has(cleanWord(words[0])) ? "names" : "words", hasCapital: words.every((word) => /^\p{Lu}/u.test(word)) };
}

/** Every first name in `line` with what follows it: { first, name, start, end, before, after, tag, ... }. */
function findFirstNames(line) {
  const found = [];
  const dates = hideDates(line);
  const pattern = /\p{L}+/gu;
  for (let match = pattern.exec(line); match; match = pattern.exec(line)) {
    const first = match[0].toLowerCase();
    const start = match.index;
    if (!COMMON_NAMES.has(first) || dates[start] === "\0" || /[\p{L}\p{N}]$/u.test(line.slice(0, start))) continue;
    const from = start + match[0].length;
    const glued = /^\d+/.exec(line.slice(from));
    if (glued && !NUMBER.test(line.slice(from))) continue; // "andi123"
    let tag = readTag(line.slice(from));
    if (tag && /number|count/.test(tag.kind) && dates.slice(from, from + tag.length).includes("\0")) tag = null;
    const end = from + (tag?.length ?? 0);
    found.push({ first, name: match[0], start, from, end, before: line.slice(0, start), after: line.slice(end), ...tag, tag: tag?.tag ?? null });
    pattern.lastIndex = tag ? end : from;
  }
  return found;
}

// Where somebody who paid or takes part is written: at the start, or behind a comma or an amount.
function placeOf(before) {
  const words = before.trim().split(/\s+/).filter(Boolean);
  while (words.length > 0 && TITLES.has(cleanWord(words.at(-1)))) words.pop();
  const last = words.at(-1) ?? "";
  const word = cleanWord(last);
  if (word === "" || /[,;:(|&+.!\-–—]$/.test(last) || /\d/.test(last)) return "start";
  if (JOINERS.has(word) || (FILLERS.has(word) && !isPaymentWord(word))) return "start";
  return isPaymentWord(word) || (isKnownWord(word) && !ITEM_WORDS.has(word)) || /^(?:di\p{L}+|oleh|by|untuk|kpd)$/u.test(word) ? "behind" : "inside";
}

const keyOf = (first, tag) => `${first} ${tag.toLowerCase()}`;
const NAMES_SHOWN = 4;

function listNames(names) {
  const shown = names.slice(0, names.length > NAMES_SHOWN ? NAMES_SHOWN - 1 : NAMES_SHOWN);
  if (shown.length < names.length) return `${shown.join(", ")}, dan ${names.length - shown.length} lainnya`;
  return shown.length < 3 ? shown.join(" dan ") : `${shown.slice(0, -1).join(", ")}, dan ${shown.at(-1)}`;
}

export class SameNames {
  /** text: the note; people: names that were added by hand; answers: what was answered before. */
  constructor(text, { answers = {}, people = [] } = {}) {
    this.answers = answers;
    this.groups = new Map(); // first name: { tags, isAlone }
    this.persons = new Set(); // "budi a": certain, or read so until it is answered
    this.maybeThings = new Set(); // "budi santoso" may be something Budi bought
    this.open = new Set(); // first names with an open question
    this.questions = [];
    for (const name of people) this.addWritten(name);
    this.scan(text);
    for (const [first, group] of this.groups) this.decide(first, group);
  }

  group(first) {
    if (!this.groups.has(first)) this.groups.set(first, { tags: new Map(), isAlone: false });
    return this.groups.get(first);
  }

  // A sender or an added name is a person for certain.
  addWritten(name) {
    const [found] = findFirstNames(name.trim());
    if (!found || placeOf(found.before) !== "start") return;
    if (!found.tag) this.group(found.first).isAlone = true;
    else this.add({ ...found, after: "" }, { isCertain: true });
  }

  add({ first, tag, kind, inBrackets }, { isCertain = false, isListed = false, hasMoney = false, isNamed = false, line = "" } = {}) {
    const { tags } = this.group(first);
    const key = keyOf(first, tag);
    if (!tags.has(key)) tags.set(key, { key, tag, kinds: new Set(), lines: new Set(), name: readName(joinTag(first, tag)).name });
    const entry = tags.get(key);
    entry.kinds.add(isCertain ? "certain" : isListed && /words|names/.test(kind) ? "listed" : kind);
    entry.inBrackets ||= Boolean(inBrackets);
    entry.hasMoney ||= hasMoney;
    entry.isNamed ||= isNamed;
    if (line) entry.lines.add(line);
  }

  // --- the whole note, before a line is read ---

  scan(text) {
    let hasSender = false;
    let isList = false;
    for (const raw of splitLines(text)) {
      const stamp = STAMP.exec(raw);
      let line = raw;
      if (stamp) {
        const message = SENDER.exec(raw.slice(stamp[0].length));
        hasSender = Boolean(message);
        isList = false;
        if (!message) continue;
        if (!PHONE.test(message[1].trim())) this.addWritten(message[1]);
        line = message[2];
      }
      line = withoutBullet(line.trim());
      const heading = LIST.exec(line);
      if (!line || (heading && !/\p{L}/u.test(heading[1]))) {
        isList = Boolean(line);
        continue;
      }
      const digits = digitsForWords(line);
      const hasMoney = findMoney(digits).length > 0;
      if (hasMoney || (line.includes(":") && !heading)) isList = false;
      this.scanLine(line, { hasSender, hasMoney, isListed: isList || Boolean(heading) });
    }
  }

  scanLine(line, { hasSender, hasMoney, isListed }) {
    const found = findFirstNames(line);
    for (const one of found) {
      const place = placeOf(one.before);
      if (one.kind === "last number" && place === "behind" && Number(one.tag) < 5) one.kind = "number"; // "dibayar Budi 2"
      const isNamed = one.kind === "words" && (PAID_BY.test(one.before) || SHARED_BY.test(one.before)) && (isEnd(one.after) || TAKES_PART.test(one.after)); // "dibayar Budi Santoso"
      if (one.tag && (isNamed || this.isEvidence(one, place, { line, hasSender, hasMoney, isListed, found }))) this.add(one, { isListed, hasMoney, isNamed, isCertain: this.isFullLabel(one, place), line });
      else if ((place === "start" || PAID_BY.test(one.before)) && !isListed && one.kind !== "names") this.group(one.first).isAlone = true;
    }
  }

  isEvidence({ first, kind, hasCapital, after }, place, { line, hasSender, hasMoney, isListed, found }) {
    if (kind === "clear") return true;
    if (/number|count/.test(kind)) return place !== "inside";
    if (place === "inside" || (place === "behind" && !hasCapital)) return false;
    if (kind === "thing") return true;
    if (isListed) return (line.includes(",") && (isEnd(after) || TAKES_PART.test(after))) || /^\S+\s+\S+$/.test(line.trim()) || found.filter((other) => other.first === first).length > 1;
    if (hasMoney) return true;
    if (hasSender && !hasCapital) return false;
    return isEnd(after) || TAKES_PART.test(after);
  }

  // "Budi Santoso: ayam 100rb" and "Budi Santoso:" above a list.
  isFullLabel({ kind, hasCapital, after }, place) {
    if (kind !== "words" || !hasCapital || place !== "start" || !/^\s*:/.test(after)) return false;
    const rest = after.replace(/^\s*:/, "");
    return !/[\p{L}\p{N}]/u.test(rest) || (/\p{L}/u.test(rest) && !startsWithMoney(rest));
  }

  // --- who is a person ---

  decide(first, { tags, isAlone }) {
    const all = [...tags.values()];
    const numbers = new Set(all.filter(({ kinds }) => ["number", "last number", "count"].some((kind) => kinds.has(kind))).map(({ tag }) => Number(tag)));
    const hasPlace = all.some(({ kinds, inBrackets }) => inBrackets && kinds.has("clear"));
    const hasWords = all.filter(({ kinds }) => ["words", "listed", "certain", "names"].some((kind) => kinds.has(kind))).length > 1;
    const certain = [];
    const unsure = [];
    for (const entry of all) {
      const { kinds, tag } = entry;
      const value = Number(tag);
      if (kinds.has("certain") || kinds.has("clear") || kinds.has("number")) certain.push(entry);
      else if (kinds.has("last number") && numbers.size > 1 && (value < 5 || numbers.has(value - 1))) certain.push(entry);
      else if ((kinds.has("count") || kinds.has("last number")) && all.length > 1) unsure.push(entry);
      else if (kinds.has("listed") && (all.length > 1 || isAlone || kinds.size > 1) && (!kinds.has("names") || hasWords)) certain.push(entry);
      else if (kinds.has("words")) unsure.push(entry);
      else if (kinds.has("names") && hasWords) unsure.push(entry);
      else if (kinds.has("thing") && hasPlace) unsure.push(entry);
    }
    for (const { key } of certain) this.persons.add(key);
    const answerOf = ({ key }) => this.answers[`tag|${key}`];
    for (const entry of unsure) if (answerOf(entry) !== "person") this.maybeThings.add(entry.key);
    const people = unsure.filter((entry) => answerOf(entry) === "person");
    const mixed = unsure.filter((entry) => answerOf(entry) === "ask");
    const left = unsure.filter((entry) => !["person", "ask", "thing"].includes(answerOf(entry)));
    for (const { key } of [...people, ...mixed]) this.persons.add(key);
    for (const entry of mixed) this.askOne(first, entry);
    if (left.length === 0) return;
    if (certain.length + people.length + mixed.length + left.length > 1) this.askGroup(first, [...certain, ...people, ...mixed], left);
    else if (!isAlone && !left[0].isNamed) return; // one "Budi Santoso" and no other Budi: the sums are the same either way
    for (const { key } of left) this.persons.add(key);
  }

  askGroup(first, known, left) {
    const all = [...known, ...left];
    const name = readName(first).name;
    const people = Object.fromEntries(left.map(({ key }) => [`tag|${key}`, "person"]));
    // Said to be different, so they are not asked about once more.
    if (known.length < 2) left.forEach((one) => all.forEach((other) => { if (other !== one) people[`same|${[one.key, other.key].sort().join("|")}`] = "no"; }));
    const things = Object.fromEntries(left.map(({ key }) => [`tag|${key}`, "thing"]));
    if (known.length === 1) things[`same|${first}|${known[0].key}`] = "yes";
    const isOneName = known.length > 1;
    const names = listNames((isOneName ? left : all).map((entry) => entry.name));
    const isBought = left.some(({ hasMoney }) => hasMoney); // two lines without an amount are no things
    const texts = isOneName ? [`${names} itu nama orang, atau barang yang dibeli ${name}?`, "Nama orang", "Barang"]
      : isBought ? [`${names} itu orang yang beda, atau barang yang dibeli satu ${name}?`, "Beda orang", `Barang, ${name}-nya cuma satu`]
        : [`${names} itu orang yang beda?`, "Ya, beda orang", `Bukan, ${name}-nya cuma satu`];
    this.open.add(first);
    this.questions.push({
      key: `names|${first}`, kind: "names", line: [...new Set(left.flatMap(({ lines }) => [...lines]))].slice(0, 3).join(", "),
      text: texts[0],
      options: [
        { label: texts[1], value: "people", answers: people },
        { label: texts[2], value: "things", answers: things },
        ...(left.length > 1 ? [{ label: "Campur, tanya satu-satu", value: "mixed", answers: Object.fromEntries(left.map(({ key }) => [`tag|${key}`, "ask"])) }] : []),
      ],
    });
  }

  askOne(first, { key, tag, name, lines }) {
    this.open.add(first);
    this.questions.push({ key: `tag|${key}`, kind: "names", line: [...lines].slice(0, 3).join(", "), text: `“${tag}” di “${name}” itu nama orang atau barang?`,
      options: [{ label: "Nama orang", value: "person" }, { label: "Barang", value: "thing" }] });
  }

  // --- while the lines are read ---

  /** The same line with "Budi A" as one word, so that nothing takes the tag for an item or a price. */
  mark(line) {
    let marked = "";
    let done = 0;
    for (const { first, name, tag, kind, from, end, inBrackets, isWhole } of findFirstNames(line)) {
      if (!tag) continue;
      const words = tag.split(" ");
      const isRun = (kind === "words" || kind === "names") && !inBrackets && !isWhole;
      let size = words.length;
      while (isRun && size > 0 && !this.persons.has(keyOf(first, words.slice(0, size).join(" ")))) size--;
      if (size === 0 || !this.persons.has(keyOf(first, isRun ? words.slice(0, size).join(" ") : tag))) continue;
      const used = isRun ? new RegExp(`^(?:\\s+\\S+){${size}}`, "u").exec(line.slice(from, end))[0].length : end - from;
      marked += line.slice(done, from - name.length) + joinTag(name, words.slice(0, size).join(" "));
      done = from + used;
      if (/^[\p{L}\p{N}]/u.test(line.slice(done))) marked += " ";
    }
    return marked + line.slice(done);
  }

  /** "Budi" and "Budi lakban": the one that may also be a thing, or null. */
  maybeThing = (a, b) => [a, b].find((key) => this.maybeThings.has(key)) ?? null;

  /** Not certain, so "lakban" elsewhere in the note is no short name for "Budi Lakban". */
  isUnsure = (key) => this.maybeThings.has(key);

  isOpen = (key) => this.open.has(key.split(" ")[0]);
}
