// Money that friends sent each other: what the note says, and what was ticked on
// the page. Works for the reader in read-notes.js, which owns people and questions.
import { PHONE } from "./chat-line.js";
import { cleanWord, readName, showTags } from "./names.js";
import { findMoney } from "./money.js";
import { isAboutSending, parsePayment, parsePaymentRow, readPaymentHeading } from "./read-payment.js";
import { formatRupiah } from "./rupiah.js";
import { ME } from "./words.js";

const REST = /^\s*(?:tinggal\s+)?(?:sisa|sisanya|kurang|kurangnya|kurangannya)(?![\p{L}])/iu;
const YES_NO = [{ label: "Ya", value: "yes" }, { label: "Bukan", value: "no" }];
const SAME = [{ label: "Ya, sama", value: "yes" }, { label: "Beda, dua kali transfer", value: "no" }];
const GETTING = /^(?:di|ke)?(?:terima|nerima|nrima|trima|menerima|dapet|dapat|dpt|masuk)$/;
export const IS_EXPENSE = "@expense";

export class Payments {
  constructor(reader, sent = []) {
    Object.assign(this, { reader, sent, found: [], withoutAmount: [], list: null, last: null, part: 0 });
  }

  // --- while the lines are read ---

  startMessage() {
    this.list = null;
  }

  startLine() {
    this.last = null;
    this.part = 0;
    if (this.list?.isOneLine) this.list = null;
  }

  /** "Yang udah transfer:" starts a list. Gives the text that is left to read. */
  readHeading(text) {
    const heading = readPaymentHeading(text);
    if (heading) {
      if (this.reader.sender && !heading.isPeople) return text.replace(":", " "); // "udah transfer: Andi 50rb" from Dodi
      const hasRest = /[\p{L}\p{N}]/u.test(heading.rest);
      if (heading.status === "plan" && hasRest && findMoney(heading.rest).length === 0) return text; // "Belum bayar: Dodi, Rina"
      this.list = { ...heading, key: `to|${this.reader.lineKey}|list`, isOneLine: hasRest };
      return hasRest ? heading.rest.replace(/:/g, " ") : "";
    }
    if (!this.list) return text;
    const row = text.replace(/:(?=\s|$)/g, " ");
    if (parsePaymentRow(withoutMoney(row), this.reader.known)) return row;
    this.list = null;
    return text;
  }

  /** true when this piece was money between friends, IS_EXPENSE when somebody said it was not, else null. */
  readPiece({ before, amount, after }, line, carry) {
    const { answers, known, line: whole } = this.reader;
    const key = `${this.reader.lineKey}|pay${this.part}`;
    const refuse = (reason, matters = true) => {
      this.reader.skip(whole, reason, matters);
      return true;
    };
    let parsed = null;
    if (this.list) {
      const row = parsePaymentRow(`${before} ${after}`, known);
      if (row) parsed = { ...row, status: this.list.status, listKey: this.list.key, to: row.to.length > 0 || !this.list.to ? row.to : [this.list.to] };
    }
    if (!parsed) {
      const own = parsePayment(before, after, known);
      parsed = own?.verb ? own : this.readNext(before, after) ?? own;
    }
    if (!parsed) return null;
    this.part++;
    if (parsed.status === "plan") return refuse("Belum ditransfer, jadi tidak dihitung.", false);
    if (answers[`to|${key}`] === IS_EXPENSE) return IS_EXPENSE;
    if (parsed.from.length > 1 || parsed.to.length > 1) return refuse("Yang transfer atau yang terima lebih dari satu orang. Tulis satu-satu, ya.");
    if (parsed.isMixed) return refuse("Kurang jelas ini belanja atau transfer ke teman. Kalau transfer, tulis misalnya “Dodi udah transfer Andi 50rb”.");

    const payment = { key, line, whole, amount: amount.value, options: amount.options, status: parsed.status, isGetting: GETTING.test(parsed.verb), isAlso: parsed.isAlso, before: parsed.before, listKey: parsed.listKey, isLoose: parsed.isLoose };
    payment.from = parsed.from.length > 0 ? this.party(parsed.from[0], carry) : null;
    payment.to = parsed.to.length > 0 ? this.party(parsed.to[0], carry) : parsed.sameTo ?? null;
    payment.maybeTo = (parsed.maybeTo ?? []).map((other) => (typeof other === "string" ? this.party(other, carry) : other));
    this.addSpeaker(payment, parsed, carry);
    this.found.push(payment);
    this.last = payment;
    return true;
  }

  /** Whether what follows on the line is still about the same person. */
  isBySpeaker(carry) {
    const speaker = this.speaker(carry);
    const own = this.last?.isGetting ? this.last.to : this.last?.from;
    return !own || (speaker !== null && isSameParty(own, speaker));
  }

  // Who wrote it is the one who sent it, or who got it. When somebody else is
  // named and one side is missing, both ways are possible.
  addSpeaker(payment, { verb, isUnclear, before }, carry) {
    if (before) return; // the same person as in the payment before it
    const speaker = this.speaker(carry);
    if (payment.listKey) {
      payment.first = speaker;
      return;
    }
    if (speaker && !(payment.to && isSameParty(payment.to, speaker))) {
      if (payment.isGetting) payment.to ??= speaker;
      else if (!payment.from && !(verb === "dibayar")) payment.from = speaker;
      else if (payment.from && !payment.to && carry.kind !== "subject" && !isSameParty(payment.from, speaker)) [payment.wayTo, payment.isWay] = [speaker, true];
    }
    if (isUnclear && payment.from && payment.to) [payment.wayTo, payment.to, payment.isWay] = [payment.to, null, true];
  }

  // "Dodi udah tf Andi 50rb, Sari 20rb": the second one has no verb of its own.
  readNext(before, after) {
    if (!this.last) return null;
    if (REST.test(before)) return { status: "plan" };
    if (!/\p{L}/u.test(`${before}${after}`)) return { status: "done", from: [], to: [], sameTo: this.last.to, verb: "", before: this.last, isAlso: true }; // "50rb + 50rb"
    const row = parsePaymentRow(`${before} ${after}`, this.reader.known);
    if (!row) return null;
    const { last } = this;
    const shared = { status: "done", from: [], to: [], verb: "", before: last };
    if (row.to.length > 0) return { ...shared, ...row };
    if (isAboutSending(`${before} ${after}`, { isGiving: true })) return { ...shared, from: row.from, maybeTo: [last.to].filter(Boolean) }; // "Dodi juga udah kirim 50rb"
    if (row.isFromSaid || last.isGetting) return { ...shared, from: row.from, sameTo: last.to, isAlso: !row.isFromSaid };
    return { ...shared, to: row.from, isAlso: true };
  }

  /** "Dodi udah transfer Andi": no amount is made up, it is shown. Says whether it was such a line. */
  readStatement(text, carry) {
    const { known, line } = this.reader;
    if (this.list) {
      const row = this.list.status === "plan" ? null : parsePaymentRow(text, known);
      if (!row) return false;
      for (const raw of row.from) this.withoutAmount.push({ from: this.party(raw, carry), to: null, line });
      return row.from.length > 0;
    }
    const isPaidOff = /(?:^|\s)lunas(?=\s|$)/i.test(text);
    const parsed = parsePayment("", text.replace(/(^|\s)lunas(?=\s|$)/gi, "$1tf"), known);
    if (!parsed || parsed.status !== "done" || parsed.isMixed || parsed.to.length > 1) return false;
    const speaker = this.speaker(carry);
    const isGetting = GETTING.test(parsed.verb);
    if (isPaidOff || isGetting ? parsed.from.length === 0 : parsed.from.length === 0 && !speaker) return false;
    const to = parsed.to.length > 0 ? this.party(parsed.to[0], carry) : isGetting ? speaker : null;
    const senders = parsed.from.length > 0 ? parsed.from.map((raw) => this.party(raw, carry)) : [speaker];
    for (const from of senders) this.withoutAmount.push({ from, to, line });
    return true;
  }

  // --- people: { key } for somebody who is in for certain, else { raw } ---

  party(raw, carry) {
    const word = cleanWord(raw);
    if (!ME.has(word)) return { raw };
    if (this.reader.sender) return this.sender();
    return (carry?.kind === "label" && this.speaker(carry)) || { key: this.reader.me(word) };
  }

  sender() {
    const { sender } = this.reader;
    return PHONE.test(sender) ? { key: this.reader.senderKey() } : { raw: sender };
  }

  speaker(carry) {
    if (carry?.kind === "sender") return this.sender();
    const isOver = carry?.saidIn && carry.saidIn !== this.reader.lineKey; // "Andi: ayam 50rb" says nothing about who writes the next line
    return carry?.key && !isOver ? { key: carry.key } : null;
  }

  keyOf({ key, raw }) {
    const { people } = this.reader;
    if (key) return people.has(this.reader.resolve(key)) ? this.reader.resolve(key) : null;
    const read = readName(raw);
    if (!read) return null;
    const found = this.reader.resolve(read.key);
    const titled = this.reader.resolve(`${read.title} ${read.key}`);
    if (read.title && people.get(found)?.title && people.get(found).title !== read.title) return people.has(titled) ? titled : null;
    return people.has(found) ? found : null;
  }

  nameOf(party) {
    const key = this.keyOf(party);
    return key ? this.reader.displayName(this.reader.people.get(key)) : readName(party.raw ?? party.key)?.name ?? "";
  }

  /** Keys of who sent to whom: never one person, so "Rin udah tf Rina" says that Rin is not Rina. */
  pairs() {
    const keyOf = ({ key, raw }) => this.reader.resolve(key ?? readName(raw)?.key ?? "");
    return [...this.found, ...this.withoutAmount].filter(({ from, to }) => from && to).map(({ from, to }) => [keyOf(from), keyOf(to)]);
  }

  // --- at the end, when everybody is known ---

  finish() {
    const noted = this.found.map((payment) => this.close(payment)).filter(Boolean);
    const once = this.askTwice(noted);
    const ticked = this.sent.map((tick) => this.readTick(tick));
    const { left, ticks } = this.askAlsoTicked(once, ticked);
    this.showWithoutAmount([...left, ...ticks]);
    return [...left, ...ticks];
  }

  // Ask one thing at a time. Gives a payment that counts, or null.
  close(payment) {
    const { key, whole: line } = payment;
    const { answers } = this.reader;
    const ask = (question) => {
      this.reader.ask({ options: [], line, ...question });
      return null;
    };
    const drop = (reason, matters = false) => {
      this.reader.skip(line, reason, matters);
      return null;
    };
    if (payment.before) payment.from ??= payment.before.from;
    if (payment.isAlso) {
      const { from } = payment;
      const answer = answers[`also|${key}`];
      if (answer === "no") return drop("Tulis satu kalimat untuk tiap transfer, ya.", true);
      if (!answer) return ask({ key: `also|${key}`, kind: "also", text: `${this.amountText(payment)} itu juga transferan${from ? ` dari ${this.nameOf(from)}` : ""}${payment.to ? ` ke ${this.nameOf(payment.to)}` : ""}?`, options: YES_NO });
    }
    if (payment.status === "open") {
      const answer = answers[`counts|${key}`];
      if (answer === "no") return drop("Belum ditransfer, jadi tidak dihitung.");
      if (!answer) return ask({ key: `counts|${key}`, kind: "counts", text: "Yang ini sudah ditransfer?", options: [{ label: "Sudah, hitung", value: "yes" }, { label: "Belum, lewati", value: "no" }] });
    }
    if (payment.amount === null) {
      const answer = answers[`amount|${key}`];
      if (answer === "skip") return drop("Tidak dihitung.");
      if (!Number.isInteger(answer) || answer <= 0) {
        const options = [...new Set(payment.options)].map((value) => ({ label: formatRupiah(value), value }));
        return ask({ key: `amount|${key}`, kind: "amount", text: "Berapa yang ditransfer?", options: [...options, { label: "Lewati", value: "skip" }], field: "amount" });
      }
      payment.amount = answer;
    }
    if (payment.isWay) {
      const answer = answers[`way|${key}`];
      const [a, b] = [this.nameOf(payment.from), this.nameOf(payment.wayTo)];
      if (!answer) {
        return ask({ key: `way|${key}`, kind: "way", text: `${formatRupiah(payment.amount)} ini dari siapa ke siapa?`,
          options: [{ label: `${a} ke ${b}`, value: "forth" }, { label: `${b} ke ${a}`, value: "back" }, { label: "Bukan dua-duanya", value: "other" }] });
      }
      if (answer === "forth") payment.to = payment.wayTo;
      if (answer === "back") [payment.from, payment.to] = [payment.wayTo, payment.from];
    }
    if (!payment.from) {
      const answer = answers[`from|${key}`];
      if (!answer) return ask({ key: `from|${key}`, kind: "from", except: payment.to && !payment.isLoose && this.keyOf(payment.to), text: `Siapa yang transfer ${formatRupiah(payment.amount)}${payment.to && !payment.isLoose ? ` ke ${this.nameOf(payment.to)}` : " ini"}?`, field: "name" });
      payment.from = { raw: String(answer) };
      if (payment.isLoose && payment.to && isSameParty(payment.from, payment.to)) payment.to = null;
    }
    if (!payment.to) {
      const toKey = payment.listKey ?? `to|${key}`;
      const answer = answers[toKey];
      if (!answer) {
        const first = [...payment.maybeTo, payment.first].filter(Boolean).map((party) => this.keyOf(party));
        const text = payment.listKey ? "Yang sudah transfer ini, transfernya ke siapa?" : `${this.nameOf(payment.from)} transfer ${formatRupiah(payment.amount)} ke siapa?`;
        return ask({ key: toKey, kind: "to", first, except: payment.listKey ? null : this.keyOf(payment.from), isMaybeExpense: !payment.listKey, text, field: "name" });
      }
      payment.to = { raw: String(answer) };
    }
    const [from, to] = [this.join(payment.from, line), this.join(payment.to, line)];
    if (from === undefined || to === undefined) return null; // asked
    if (from === null) return drop(`${this.nameOf(payment.from)} tidak ikut patungan, jadi tidak dihitung.`);
    if (to === null) return drop(`${this.nameOf(payment.to)} tidak ikut patungan. Kalau ini belanja, tulis barangnya, ya.`, true);
    if (from === to) return drop("Yang transfer dan yang terima orang yang sama.", !payment.listKey);
    return { key, line: payment.line, whole: line, from, to, amount: payment.amount, isTicked: false, isCounted: true, reason: "" };
  }

  amountText = ({ amount, options }) => (amount ?? options[0] ? formatRupiah(amount ?? options[0]) : "Yang ini");

  /** The key of somebody who takes part, null when not, undefined when that is asked now. */
  join(party, line) {
    const key = this.keyOf(party);
    if (key) return key;
    const raw = showTags(party.raw ?? party.key);
    if (this.reader.answers[`joins|${raw.toLowerCase()}`] === "no") return null;
    return this.reader.askJoins(raw, line) ?? undefined;
  }

  // Dodi writes "udah tf 50rb", Andi writes "udah terima 50rb": one transfer or two?
  askTwice(payments) {
    const kept = [];
    for (const payment of payments) {
      const isRepeated = kept.some((other) => other.from === payment.from && other.to === payment.to && other.amount === payment.amount);
      if (!isRepeated || this.askSame(`twice|${payment.key}`, payment, "tertulis dua kali di catatan") === "no") kept.push(payment);
    }
    return kept;
  }

  askSame(key, payment, where) {
    const answer = this.reader.answers[key];
    const names = [payment.from, payment.to].map((person) => this.nameOf({ key: person }));
    if (answer === "yes") this.reader.skip(payment.whole, "Transfer yang sama, dihitung sekali.", false);
    if (!answer) this.reader.ask({ key, kind: "twice", line: payment.whole, options: SAME, text: `${names[0]} transfer ${formatRupiah(payment.amount)} ke ${names[1]} ${where}. Itu transfer yang sama?` });
    return answer;
  }

  readTick({ id, from, to, fromName, toName, amount, rounding, seen }) {
    const find = (key, name) => {
      const answer = this.reader.answers[`who|${key}`];
      return this.keyOf({ key }) ?? (answer ? this.keyOf({ raw: String(answer) }) : null) ?? this.keyOf({ raw: name });
    };
    const keys = [find(from, fromName), find(to, toName)];
    const missing = [fromName, toName].filter((_, index) => !keys[index]);
    const isOne = keys[0] !== null && keys[0] === keys[1];
    const reason = missing.length > 0 ? `${missing.join(" dan ")} tidak ada lagi di catatan.` : isOne ? "Yang transfer dan yang terima orang yang sama." : "";
    return { key: `tick|${id}`, id, fromName, toName, from: keys[0], to: keys[1], amount, rounding, seen, isTicked: true, isCounted: !reason, reason };
  }

  // Ticked first and written in the note later: most likely the same money.
  askAlsoTicked(noted, ticks) {
    const left = [...noted];
    const taken = new Set();
    const isPair = (a, b) => a.from === b.from && a.to === b.to;
    const checked = ticks.map((tick) => {
      if (!tick.isCounted) return tick;
      const pairs = noted.filter((payment) => isPair(payment, tick));
      const open = pairs.filter((payment) => !taken.has(payment));
      if (pairs.length <= tick.seen || open.length === 0) return tick;
      const other = open.find(({ amount }) => amount === tick.amount) ?? open.at(-1);
      const key = `twice|${tick.key}|${other.key}`;
      const answer = this.reader.answers[key];
      if (answer === "no") return tick;
      taken.add(other);
      if (answer === "yes" && other.amount !== tick.amount) return { ...tick, isCounted: false, isSame: true, reason: "Sudah dihitung dari catatan." };
      this.askSame(key, other, `ada di catatan, padahal kamu sudah menandai ${formatRupiah(tick.amount)}`);
      left.splice(left.indexOf(other), 1);
      return tick;
    });
    return { left, ticks: checked };
  }

  showWithoutAmount(payments) {
    for (const { from, to, line } of this.withoutAmount) {
      const sender = this.join(from, line);
      if (sender === undefined) this.reader.skip(line, "Belum ada jumlahnya.", true);
      else {
        const receiver = to && this.keyOf(to);
        const isKnown = sender === null || payments.some((payment) => payment.isCounted && payment.from === sender && (!receiver || payment.to === receiver));
        this.reader.skip(line, isKnown ? "" : "Belum ada jumlahnya. Tulis jumlahnya, atau ketuk “Sudah ditransfer” di atas.", !isKnown);
      }
    }
  }

  /** The names to choose from are only complete at the end. */
  writeQuestion({ first = [], except, isMaybeExpense, ...question }, people) {
    const others = people.filter(({ key }) => key !== except);
    const ordered = [...others.filter(({ key }) => first.includes(key)), ...others.filter(({ key }) => !first.includes(key))];
    const options = ordered.map(({ name }) => ({ label: name, value: name }));
    if (isMaybeExpense) options.push({ label: "Bukan ke teman, ini belanja", value: IS_EXPENSE });
    return { ...question, options };
  }
}

const isSameParty = (a, b) => (a.key ?? readName(a.raw)?.key) === (b.key ?? readName(b.raw)?.key);

function withoutMoney(text) {
  let left = text;
  for (const { start, end } of findMoney(text).reverse()) left = `${left.slice(0, start)} , ${left.slice(end)}`;
  return left;
}
