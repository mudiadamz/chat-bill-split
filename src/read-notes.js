// Read a note about who paid for what. Pure: the same text and the same answers
// always give the same result. A question is allowed, a wrong number without a
// question never is, and what was not read is in `unread`.
import { LIST, PHONE, SENDER, splitLines, STAMP, withoutBullet } from "./chat-line.js";
import { findMoney, withDigits } from "./money.js";
import { areAlike, cleanWord, isFiller, isShortOfKnown, isWorthAsking, mayBeName, readName, showTags, split, takeNames } from "./names.js";
import { IS_EXPENSE, Payments } from "./payments.js";
import { hasOpenNumber, isYear, namesOccasion } from "./plain-numbers.js";
import { isAboutSending } from "./read-payment.js";
import { SameNames } from "./same-names.js";
import { COMMON_NAMES, COUNT_WORDS, FILLERS, ITEM_WORDS, JOINERS, ME, NOT, STOP_WORDS, TITLES, VERBS } from "./words.js";
import { formatRupiah } from "./rupiah.js";

const NOT_A_PAYMENT = /(?:^|[^\p{L}])(?:utang|hutang|ngutang|kembalian|kembaliannya|kembaliin|dibalikin|balikin|refund|cashback|diskon|discount|disc|potongan|voucher|kurang|sisa|lunas|saldo|ganti|gantiin|nagih|tagih|patungannya|iuran)(?![\p{L}])/iu;
const NOT_PAID_YET = /(?:^|[^\p{L}])(?:belum|blm|belom|blom)(?:\s+\p{L}+)?\s+(?:di)?(?:bayar|transfer|tf|lunas)\p{L}*|¤\s*(?:belum|blm|belom|blom)(?:\s+ya)?\s*$/iu;
const DEBT = /(?:^|[^\p{L}])(?:ngutang|utang|hutang)(?![\p{L}])/iu;
const PLAN = /(?:^|[^\p{L}])(?:nanti|ntar|mau|kayaknya|kyknya|keknya|rencana|rencananya|budget|budgetnya|estimasi|besok|kira-kira|kira2|kira|sekitar|sktr|(?:ga|gak|nggak|tidak|tdk) jadi|gajadi|batal|jangan|harusnya|mungkin)(?![\p{L}])|\?/iu;
const TOTAL = /^\s*(?:grand\s+)?(?:total|totalnya|jumlah|jumlahnya|semuanya|ttl)(?![\p{L}])/iu;
const NOT_PAID_LIST = /^\s*(?:(?:yang|yg)\s+)?(?:belum|blm|belom|ga|gak|nggak|tidak)\s+(?:bayar|transfer|tf|trf|keluar uang|ikut bayar)\s*:?\s*(?=\p{L})([^]*)$/iu;
const PAID_BY = /^(?:di(?:bayar|talang|beli|tutup|cover|transfer|pesan|pesen)(?:in|i|kan)?|by|oleh)$/;
const EXCEPT = /^(?:tanpa|kecuali|selain|minus|tnp)$/;
const FOR = /^(?:buat|untuk|utk|bwt|bagi|khusus|cuma|cuman|punya)$/;
const TO_OR_FROM = /^(?:ke|kpd|kepada|dari|dr)$/;
const JOIN_VERB = /^(?:ikut|ikutan|join|minum|makan|ngopi|nginep|nginap|pesen|pesan|pake|pakai|dapet|kebagian)$/;
const REPAY_VERB = /^(?:tf|transfer|trf|bayar|membayar|kirim|ngirim|balikin|ganti|gantiin|bayarkan)$/;
const IS_NOT = new RegExp(`^${NOT}$`);
const NOTHING_AT_ALL = /^\s*(?:rp\.?\s*)?(?:0(?:[.,]0+)?|nol)(?:,-)?\s*$/i;
const NOTHING = /(^|[,;]\s*)(\p{L}[\p{L}\s]{0,38}?)(?:\s*:\s*(?:rp\.?\s*)?|\s+rp\.?\s*|\s+(?=\d\s*(?:rb|ribu|rupiah|perak|k|jt|juta)))(?:0(?:[.,]0+)?|nol)(?:\s*(?:rb|ribu|rupiah|perak|k|jt|juta))?(?:,-)?(?=\s*(?:$|[,;]))/giu;

export function readNotes(text, options = {}) {
  // A nickname is often only clear on a later line, so the note is read again
  // with the people that were found.
  let known = new Set();
  let reader;
  const sameNames = new SameNames(text, options);
  for (let round = 0; round < 3; round++) {
    reader = new Reader(options, known, sameNames);
    reader.read(text);
    const found = new Set([...reader.people.keys(), ...reader.aliases.keys()].filter((key) => !ME.has(key) && !sameNames.isUnsure(key)));
    if ([...found].every((key) => known.has(key))) break;
    known = new Set([...known, ...found]);
  }
  return reader.finish();
}

class Reader {
  constructor({ answers = {}, people = [], edits = {}, sent = [] }, known, sameNames) {
    Object.assign(this, { answers, added: people, edits, known, sameNames });
    this.people = new Map();
    this.aliases = new Map();
    this.together = []; // names written in one list are different people
    this.apart = []; // so are these, for a short name only
    this.expenses = [];
    this.questions = new Map();
    this.unread = [];
    this.exclusions = [];
    this.counts = [];
    this.mentioned = []; // "Dodi nyusul": is Dodi one of them?
    this.senders = new Map();
    this.payments = new Payments(this, sent);
    this.lineCounts = new Map();
    for (const question of sameNames.questions) this.ask(question); // who somebody is comes before what they paid
    for (const [key, answer] of Object.entries(answers)) {
      const [kind, first, second] = key.split("|");
      if (kind === "same" && answer === "yes") this.aliases.set(second, first);
    }
  }

  // --- people ---

  /** isPassing: only mentioned in what somebody else paid. */
  person(raw, { isAdded = false, isPassing = false } = {}) {
    const word = cleanWord(raw);
    if (ME.has(word)) return this.me(word);
    const read = readName(raw);
    if (!read) return null;
    let key = this.resolve(read.key);
    const existing = this.people.get(key);
    if (existing && read.title && existing.title && existing.title !== read.title) key = this.resolve(`${read.title} ${read.key}`);
    if (!this.people.has(key)) this.people.set(key, { key, title: read.title, name: read.name, hasBare: !read.title, isAdded, isSecond: key.startsWith(`${read.title} `), isIntroduced: false, line: isAdded ? "" : this.line });
    const person = this.people.get(key);
    if (read.key === key) person.name = read.name; // not the "Rin" that came before "Rina"
    if (!isPassing) person.isIntroduced = true;
    if (!read.title) person.hasBare = true;
    person.title ||= read.title;
    return key;
  }

  displayName(person) {
    return person.title && (!person.hasBare || person.isSecond) ? `${capital(person.title)} ${person.name}` : person.name;
  }

  resolve(key) {
    const seen = new Set();
    while (this.aliases.has(key) && !seen.has(key)) {
      seen.add(key);
      key = this.aliases.get(key);
    }
    return key;
  }

  me(word) {
    if (this.sender) return this.senderKey();
    return this.asked("aku", `“${word}” itu siapa?`, "Aku");
  }

  asked(id, text, fallback) {
    const key = `who|${id}`;
    const answer = this.answers[key];
    if (answer) return this.person(String(answer));
    this.ask({ key, kind: "who", text, options: [], field: "name", line: this.line });
    if (!this.people.has(id)) this.people.set(id, { key: id, title: "", name: fallback, hasBare: true, isUnnamed: true });
    return id;
  }

  senderKey() {
    if (PHONE.test(this.sender)) return this.asked(this.sender, `${this.sender} itu siapa?`, `Nomor …${this.sender.replace(/\D/g, "").slice(-4)}`);
    return this.person(this.sender);
  }

  ask(question) {
    if (!this.questions.has(question.key)) this.questions.set(question.key, question);
    return this.questions.get(question.key);
  }

  skip(text, reason = "", matters = true) {
    if (/[\p{L}\p{N}]/u.test(text)) this.unread.push({ text: showTags(text).trim(), reason, matters });
  }

  // --- lines ---

  read(text) {
    this.sender = null;
    this.carry = null; // whose lines these are: { key, kind, isUsed }
    this.isList = false;
    for (const line of splitLines(text)) this.readRaw(line);
  }

  readRaw(line) {
    this.line = line.trim();
    const count = (this.lineCounts.get(this.line) ?? 0) + 1;
    this.lineCounts.set(this.line, count);
    this.lineKey = `${this.line}#${count}`;
    this.part = 0;
    this.payments.startLine();
    const stamp = STAMP.exec(line);
    if (stamp) {
      const message = SENDER.exec(line.slice(stamp[0].length));
      this.isList = false;
      this.payments.startMessage();
      if (!message) {
        this.sender = null;
        this.carry = null;
        return this.skip(line, "", false);
      }
      this.sender = message[1].trim();
      this.carry = null;
      if (!this.senders.has(this.sender)) this.senders.set(this.sender, this.line);
      this.line = message[2].trim();
    }
    if (!this.line) {
      if (this.carry?.isUsed) this.carry = null;
      this.isList = false;
      this.payments.startMessage();
      return;
    }
    if (/^<?(?:media|gambar|video|audio|stiker|sticker|foto)[^>]{0,20}(?:omitted|tidak disertakan|dihilangkan)>?$|^pesan ini (?:dihapus|telah dihapus)/i.test(this.line)) return this.skip(this.line, "", false);
    this.readLine(this.sameNames.mark(withoutBullet(this.line)));
  }

  readLine(line) {
    // Two sentences are two lines, but "Rp. 5.000" is not.
    for (const sentence of this.splitNothing(line).replace(/((?!rp)[\p{L}\p{N}]{2,})[.!]+\s+(?=\p{L})/giu, "$1\n")
      .replace(/(^|\s)(\p{L}+)\s+(?:0|nol)(?=\s*(?:,|$)|\s+\p{Lu})/gu, "\n$2\n").split("\n")) this.readSentence(sentence);
  }

  // "Sari: 0rb" and "Sari: Rp0" say the same as "Sari 0": in, and paid nothing.
  splitNothing(line) {
    return line.replace(NOTHING, (whole, before, name) => {
      const tokens = split(name);
      const isPerson = takeNames(tokens, this.known).used === tokens.length || (tokens.length === 1 && mayBeName(name));
      if (!isPerson) return whole;
      this.carry = null;
      return `${before}\n${name}\n`;
    });
  }

  readSentence(line) {
    let text = withDigits(this.payments.readHeading(line.replace(/(\d),-+/g, "$1"))).replace(/(\p{L}|\)|^)(\s*)[-–—](\s*)(?=(?:rp\.?\s?)?\d)/giu, "$1 ");
    const label = /^\s*([^:\d]{1,40}?)\s*:\s*([^]*)$/u.exec(text);
    if (label && findMoney(label[1]).length === 0 && !LIST.test(label[1]) && !COUNT_WORDS.has(cleanWord(label[1].split(/\s+/).at(-1)))) {
      const [amount] = findMoney(label[2]);
      const isBare = amount && !/[\p{L}\p{N}]/u.test(label[2].slice(0, amount.start));
      text = isBare && isAboutSending(label[1]) ? `${label[1]} ${label[2]}` : this.readLabel(label[1], label[2]);
    }
    if (text === null) return;
    const money = findMoney(text);
    if (money.length === 0) return this.readStatement(text);
    if (this.isTitle(text, money)) return this.readStatement(text, { hasYear: true });
    this.isList = false;
    this.readExpenses(text, money);
  }

  // "Liburan Bali 2027", without anybody who may have paid 2.027.
  isTitle(text, money) {
    if (this.carry || !money.every(({ value, options }) => value === null && options.length === 1 && isYear(options[0]))) return false;
    const tokens = split(text);
    if (tokens.length === 1) return !this.sender;
    return namesOccasion(text) && !tokens.some((token, index) => VERBS.has(cleanWord(token)) || ME.has(cleanWord(token)) || takeNames(tokens.slice(index), this.known).used > 0);
  }

  // "Andi: ...", "Yang dibayar Andi: ...", "Belanja: ...". Gives the text that is left, or null.
  readLabel(label, rest) {
    if (TOTAL.test(label)) return `${label} ${rest}`;
    const hasRest = /[\p{L}\p{N}]/u.test(rest);
    const tokens = split(label).filter((token) => {
      const word = cleanWord(token);
      return ME.has(word) || !(FILLERS.has(word) || VERBS.has(word) || PAID_BY.test(word) || word === "oleh");
    });
    const { names, used } = takeNames(tokens, this.known);
    const isOnlyNames = used === tokens.length && names.length > 0;
    if (isOnlyNames && names.length === 1) return this.startLabel(names[0], hasRest, rest);
    if (isOnlyNames) { // two payers, one amount
      if (hasRest) this.skip(`${label}: ${rest}`, "Yang bayar lebih dari satu orang. Tulis masing-masing bayar berapa, ya.");
      else names.forEach((name) => this.person(name));
      this.carry = null;
      return null;
    }
    const isOneWord = tokens.length === 1 && mayBeName(tokens[0]);
    const isMerged = isOneWord && this.aliases.has(cleanWord(tokens[0]));
    const isFullName = tokens.length === 2 && tokens.every((token) => mayBeName(token) && /^\p{Lu}/u.test(token));
    const money = hasRest ? findMoney(rest) : [];
    const isBareAmount = money.length === 1 && !/\p{L}/u.test(rest.slice(0, money[0].start));
    if (isOneWord && !hasRest && !isMerged && this.answers[`joins|${cleanWord(tokens[0])}`] !== "yes") { // "Mbul:" or "Rincian:"?
      this.carry = null;
      this.askJoins(tokens[0], `${label}:`);
      return null;
    }
    if ((isOneWord || isFullName) && !isBareAmount && (money.length > 0 || !hasRest)) return this.startLabel(tokens.join(" "), hasRest, rest);
    if (isBareAmount) return `${label} ${rest}`;
    this.carry = null;
    if (money.length === 0) return `${label} ${rest}`;
    this.skip(label, "", false); // a heading, such as "Belanja:"
    return rest;
  }

  startLabel(name, hasRest, rest) {
    this.carry = { key: this.person(name), kind: "label", isUsed: hasRest, saidIn: hasRest ? this.lineKey : null };
    return hasRest ? rest : null;
  }

  // --- lines without an amount ---

  readStatement(text, { hasYear = false } = {}) {
    const tokens = split(text);
    if (tokens.length === 0) return;
    if (this.readCount(tokens)) return;
    if (this.sender && !this.carry && NOTHING_AT_ALL.test(text)) return void this.senderKey();
    const list = LIST.exec(text) ?? NOT_PAID_LIST.exec(text);
    if (list) {
      if (!/\p{L}/u.test(list[1])) {
        this.isList = true;
        return;
      }
      if (this.readList(split(list[1].replace(/^\s*:/, "")))) return;
    }
    if (this.payments.readStatement(text, this.carry ?? (this.sender ? { kind: "sender" } : null))) return;
    const { names, used } = takeNames(tokens, this.known, { acceptsNew: this.isList });
    const after = tokens.slice(used).filter((token) => !isFiller(token) && !/^(?:0|nol|rp0|kosong)$/.test(cleanWord(token)));
    if (names.length > 0) {
      if (after.length === 0) return this.addTogether(names);
      const words = after.map(cleanWord);
      if (words.length === 1 && IS_NOT.test(words[0])) return this.addTogether(names);
      if (/^(?:gausah|gratis|free|ditraktir|dibayarin)$/.test(words[0]) || (IS_NOT.test(words[0]) && /^(?:usah|perlu)$/.test(words[1] ?? ""))) {
        this.exclude(names, "", text);
        return;
      }
      if (IS_NOT.test(words[0]) && /^(?:di)?(?:bayar|keluar|beli|nalangin|talangin|ngeluarin|modal|patungan)/.test(words[1] ?? "")
        && !/\d/.test(text) && words.slice(2).every((word) => /^(?:apa|apa2|apaapa|sama|sekali|uang|duit|sepeser|pun|sepeserpun|samsek|kok)$/.test(word) || FILLERS.has(word))) return this.addTogether(names);
      if (IS_NOT.test(words[0]) && JOIN_VERB.test(words[1] ?? "")) {
        const isJoin = /^(?:ikut|ikutan|join|pake|pakai|dapet|kebagian)$/.test(words[1]);
        const things = after.slice(2).filter((token) => !/^(?:yang|yg|buat|untuk|patungan|bayar|acara|dateng|datang)$/.test(cleanWord(token)));
        const item = things.length > 0 ? things.map(cleanWord).join(" ") : isJoin ? "" : words[1];
        if (item) this.addTogether(names); // not this one thing, so the rest is shared
        this.exclude(names, item, text);
        return;
      }
      if (words.every((word) => /^(?:ikut|ikutan|join|gabung|nyusul|dateng|datang|hadir|patungan|ada)$/.test(word))) return this.addTogether(names);
    }
    if (names.length > 0) this.mentioned.push(...names.filter((name) => !ME.has(cleanWord(name))).map((name) => ({ name, line: this.line })));
    const first = cleanWord(tokens[0]);
    if (tokens.length === 1 && mayBeName(tokens[0]) && !this.sender) return this.askJoins(tokens[0].replace(/[^\p{L}]/gu, ""), text);
    if (tokens.length === 2 && !this.sender && /^\p{Lu}/u.test(tokens[0]) && mayBeName(tokens[0]) && names.length === 0 && /^\p{L}$/u.test(tokens[1])) return this.askJoins(text.trim(), text); // "Memet A"
    if (tokens.length > 1 && mayBeName(tokens[0]) && IS_NOT.test(cleanWord(tokens[1])) && /^bayar/.test(cleanWord(tokens[2] ?? "")) && !/\d/.test(text)) return this.addTogether([tokens[0]]);
    const matters = hasOpenNumber(text, { hasYear }) || (/(?:^|\s)(?:ikut\p{L}*|tanpa|cuma|kecuali|khusus|buat|untuk|bayar\p{L}*|beli\p{L}*)(?![\p{L}])/iu.test(text) && !STOP_WORDS.has(first) && tokens.length > 1 && !ITEM_WORDS.has(first)) || EXCEPT.test(first)
      || (names.length > 0 && tokens.some((token) => ITEM_WORDS.has(cleanWord(token)) || /^(?:cuma|cuman|doang|traktir\p{L}*)$/u.test(cleanWord(token))));
    this.skip(text, matters ? "Belum ikut dihitung." : "", matters);
  }

  readList(tokens) {
    const names = [];
    const left = [];
    for (let index = 0; index < tokens.length;) {
      const taken = takeNames(tokens.slice(index), this.known, { acceptsNew: true });
      names.push(...taken.names);
      index += taken.used;
      if (index < tokens.length) {
        const word = cleanWord(tokens[index]);
        if (word && !FILLERS.has(word) && !JOINERS.has(word)) left.push(tokens[index]);
        index++;
      }
    }
    if (names.length === 0 || left.some((token) => JOIN_VERB.test(cleanWord(token)) || IS_NOT.test(cleanWord(token)))) return false;
    this.addTogether(names);
    if (left.length > 0) this.skip(left.join(" "), "", hasOpenNumber(left.join(" ")));
    return true;
  }

  // "kita berlima", "5 orang: Andi, Budi"
  readCount(tokens) {
    const words = tokens.map(cleanWord);
    const at = words.findIndex((word, index) => COUNT_WORDS.has(word) || (/^\d{1,2}$/.test(word) && /^(?:orang|org)$/.test(words[index + 1] ?? "")));
    if (at < 0) return false;
    const count = COUNT_WORDS.get(words[at]) ?? Number(words[at]);
    const rest = [...tokens.slice(0, at), ...tokens.slice(at + (COUNT_WORDS.has(words[at]) ? 1 : 2))]
      .filter((token) => !/^(?:kita|kami|ada|peserta|anggota|personil|jumlah|jumlahnya|total|cuma|yang|yg|ikut|patungan|bagi|dibagi|buat|untuk|orangnya|semua)?$/.test(cleanWord(token)));
    if (rest.length > 0 && !this.readList(rest)) return false;
    if (count >= 2) this.counts.push({ count, text: showTags(tokens.join(" ")) });
    return true;
  }

  exclude(names, item, text) {
    this.exclusions.push({ people: names.map((name) => (ME.has(cleanWord(name)) ? this.person(name) : this.resolve(readName(name).key))), item: showTags(item), text });
  }

  addTogether(names) {
    const keys = names.map((name) => this.person(name));
    if (keys.length > 1) this.together.push(keys);
    else if (this.isList) (this.listKeys ??= []).push(keys[0]);
  }

  askJoins(raw, line) {
    const name = showTags(raw);
    const key = `joins|${name.toLowerCase()}`;
    const answer = this.answers[key];
    if (answer === "yes" || this.aliases.has(readName(name)?.key)) return this.person(name);
    if (answer === "no") return this.skip(line, "", false);
    this.ask({ key, kind: "joins", name, text: `${readName(name)?.name ?? name} ikut patungan?`, options: YES_NO, line });
    return null;
  }

  // --- lines with amounts ---

  readExpenses(text, money) {
    this.isSending = isAboutSending(text);
    const statements = [];
    const pieces = this.cut(text.replace(/[()[\]"“”]/g, " "), money, statements);
    const wasCarried = this.carry;
    const start = this.expenses.length;
    let lineCarry = null;
    for (const piece of pieces) {
      const result = this.readPiece(piece, lineCarry ?? this.carry ?? (this.sender ? { kind: "sender" } : null));
      lineCarry = result?.carry ?? (result?.endsCarry ? { kind: "none" } : lineCarry);
    }
    if (this.carry) this.carry.isUsed = true;
    // Another person's line ends the list under a heading.
    if (wasCarried && lineCarry && lineCarry.key !== wasCarried.key) this.carry = null;
    const made = this.expenses.slice(start);
    if (this.sender && made.length > 0) this.senderKey();
    this.askScope(made);
    statements.forEach((statement) => this.readStatement(statement));
  }

  // Cut a line into { before, amount, after } for each amount.
  cut(text, money, statements) {
    const pieces = money.map((amount) => ({ amount: { ...amount, text: text.slice(amount.start, amount.end) }, before: "", after: "" }));
    pieces[0].before = text.slice(0, money[0].start);
    const tail = text.slice(money.at(-1).end);
    const isAmountFirst = money.length > 1 && !this.isSending && /\p{L}/u.test(tail)
      && takeNames(split(pieces[0].before), this.known).used === split(pieces[0].before).length
      && takeNames(split(text.slice(money[0].end, money[1].start)), this.known).used === 0
      && !/^\s*(?:[,;]|dan\b|sama\b|terus\b|di(?:bayar|talang)|tanpa\b|buat\b|untuk\b)/i.test(text.slice(money[0].end));
    money.forEach((amount, index) => {
      const isLast = index === money.length - 1;
      const between = isLast ? tail : text.slice(amount.end, money[index + 1].start);
      if (isAmountFirst && !isLast) {
        pieces[index].after = between.replace(/[,;+&]\s*$/, "");
        return;
      }
      const chunks = between.split(/[,;|]/);
      let previous = "";
      // What follows directly, without a comma: "tanpa Rina", "dibayar Budi", then maybe the next thing.
      const [own, rest] = this.cutModifiers(chunks[0], isLast || chunks.length > 1);
      previous = own;
      let index2 = 1;
      const next = rest ? [rest] : [];
      if (!rest) {
        for (; index2 < chunks.length - (isLast ? 0 : 1); index2++) {
          const isLoneName = money.length === 1 && takeNames(split(pieces[0].before), this.known).used === 0;
          if (!this.belongsBefore(chunks[index2], previous, isLoneName)) break;
          previous += ` , ${chunks[index2]}`;
        }
      }
      next.push(...chunks.slice(index2));
      pieces[index].after = previous;
      if (!isLast) pieces[index + 1].before = next.join(", ");
      else for (const chunk of next) if (/[\p{L}\p{N}]/u.test(chunk)) statements.push(chunk);
    });
    return pieces;
  }

  cutModifiers(chunk, takesAll) {
    if (takesAll) return [chunk, ""];
    const tokens = split(chunk);
    let index = 0;
    let end = 0;
    while (index < tokens.length) {
      const word = cleanWord(tokens[index]);
      const isModifier = PAID_BY.test(word) || EXCEPT.test(word) || FOR.test(word) || (this.isSending && TO_OR_FROM.test(word));
      if (!isModifier && !(FILLERS.has(word) && word !== "yang")) break;
      index++;
      if (!isModifier) continue;
      while (index < tokens.length && /^(?:sama|oleh|dulu|dl)$/.test(cleanWord(tokens[index]))) index++;
      const { used } = takeNames(tokens.slice(index), this.known, { acceptsShort: EXCEPT.test(word) || FOR.test(word) });
      if (used === 0) break;
      index += used;
      end = index;
    }
    const rest = tokens.slice(end);
    while (rest.length > 0 && (JOINERS.has(cleanWord(rest[0])) || /^(?:terus|trus|lalu)?$/.test(cleanWord(rest[0])))) rest.shift();
    return [tokens.slice(0, end).join(" "), rest.join(" ")];
  }

  belongsBefore(chunk, previous, isLoneName) {
    const tokens = split(chunk);
    if (tokens.length === 0) return true;
    const first = cleanWord(tokens[0]);
    if (PAID_BY.test(first) || EXCEPT.test(first) || (FOR.test(first) && takeNames(tokens.slice(1), this.known).used > 0)) return true;
    if (this.isSending && TO_OR_FROM.test(first) && takeNames(tokens.slice(1), this.known).used > 0) return true;
    const start = JOINERS.has(first) ? 1 : 0;
    const isAfterNames = split(previous).some((token) => EXCEPT.test(cleanWord(token)) || FOR.test(cleanWord(token)));
    const { names, used } = takeNames(tokens.slice(start), this.known, { acceptsShort: isAfterNames });
    if (names.length === 0) return false;
    const rest = tokens.slice(start + used).map(cleanWord).filter((word) => word && !FILLERS.has(word));
    if (rest.length === 0 && names.length === 1 && isLoneName) return true;
    if (/^(?:yang|yg)$/.test(cleanWord(tokens[start + used])) && VERBS.has(cleanWord(tokens[start + used + 1]))) return true;
    if (rest.length === 0) return isAfterNames;
    return IS_NOT.test(rest[0]) && /^(?:ikut|ikutan)$/.test(rest[1] ?? "") && rest.length === 2;
  }

  readPiece(piece, carry) {
    const { before, amount, after } = piece;
    const shown = showTags(`${before} ${amount.text} ${after}`).replace(/\s+/g, " ").trim();
    const whole = `${before} ¤ ${after}`;
    if (TOTAL.test(before) && split(before).length <= 3) {
      this.totals ??= [];
      this.totals.push({ value: amount.value ?? amount.options[0], text: shown });
      return null;
    }
    const payment = this.payments.readPiece(piece, shown, carry);
    if (payment === true) return this.payments.isBySpeaker(carry) ? null : { endsCarry: true };
    const isExpense = payment === IS_EXPENSE;
    if (DEBT.test(whole)) this.debtLine = this.lineKey;
    const isPartOfDebt = this.debtLine === this.lineKey && /(?:^|\s)(?:di)?(?:bayar|cicil)(?=\s|$)/i.test(whole) && !split(whole).some((token) => ITEM_WORDS.has(cleanWord(token)));
    if (!isExpense && (NOT_A_PAYMENT.test(whole) || isPartOfDebt)) return this.refuse(shown, "Belum ikut dihitung. Tulis yang dibayar saja, ya.");
    if (NOT_PAID_YET.test(whole)) return this.refuse(shown, "Belum dibayar, jadi tidak dihitung.");

    const head = this.takeModifiers(split(before));
    const tail = this.takeModifiers(split(after), true);
    const marks = {
      payers: [...head.payers, ...tail.payers], only: [...head.only, ...tail.only], without: [...head.without, ...tail.without], count: head.count ?? tail.count,
    };
    const subject = this.takeSubject(head.rest, tail.rest, marks.payers.length > 0);
    if (subject.names.length > 1 || marks.payers.length > 1) return this.refuse(shown, "Yang bayar lebih dari satu orang. Tulis masing-masing bayar berapa, ya.");
    if (!isExpense && subject.isRepayment) return this.refuse(shown, "Kurang jelas ini belanja atau transfer ke teman.");

    let payer = null;
    let origin = null;
    if (marks.payers.length > 0) [payer, origin] = [this.person(marks.payers[0]), "by"];
    else if (subject.names.length > 0) [payer, origin] = [this.person(subject.names[0]), "subject"];
    else if (carry?.kind === "sender") [payer, origin] = [this.senderKey(), "sender"];
    else if (carry?.key) [payer, origin] = [carry.key, "carry"];

    let words = trimWords([...subject.rest, ...tail.rest]);
    const key = `${this.lineKey}|${this.part++}`;
    const expense = { key, line: shown, payer, amount: amount.value, item: "", only: null, without: [], isCounted: true };

    // A person's name between the words of the item: paid by, or for that person?
    const inside = marks.only.length > 0 ? null : this.findPerson(words);
    let suspect = null;
    if (inside) {
      if (origin === "sender" || !payer) suspect = inside.name;
      else this.askOnlyFor(expense, inside, words);
      if (this.answers[`scope|${key}`] || suspect) words = trimWords(words.filter((_, index) => index < inside.index || index >= inside.index + inside.length));
    }
    expense.item = showTags(words.join(" ")).replace(/\s+([,.])/g, "$1").replace(/^[\s,.=:+&/-]+|[\s,.=:+&/-]+$/g, "");
    const unknown = this.unknownPerson(expense.item, origin, carry);
    const isTail = inside && !origin && tail.rest.length > 0 && takeNames(tail.rest.filter((token) => !isFiller(token)), this.known).used === tail.rest.filter((token) => !isFiller(token)).length;
    if (isTail && this.isTailPayer(inside.name)) expense.payer = this.person(inside.name);
    else if (isTail && this.questions.has("tail|payer")) this.person(inside.name);
    else if (suspect || !payer || unknown) this.askPayer(expense, { suspect, unknown, fallback: payer });
    if (amount.value === null) this.askAmount(expense, amount);
    if (PLAN.test(whole)) this.askCounts(expense);
    if (expense.isDropped) return null;

    const isPassing = true;
    expense.without = marks.without.map((name) => this.person(name, { isPassing }));
    if (marks.only.length > 0) expense.only = marks.only.map((name) => this.person(name, { isPassing }));
    for (const keys of [expense.without, expense.only ?? []]) if (keys.length > 1) this.apart.push(keys);
    if ((head.isWithPayer || tail.isWithPayer) && expense.payer) expense.only.push(expense.payer);
    if (expense.forOne) expense.only = [this.person(expense.forOne, { isPassing })];
    expense.count = marks.count;
    expense.hasMarks = marks.only.length > 0 || marks.without.length > 0;
    expense.isMarkedAfter = tail.only.length > 0 || tail.without.length > 0;
    this.expenses.push(expense);
    if (origin === "subject") {
      // "Andi beli ayam 180rb, arang 35rb" is all Andi. "Andi 180rb, sate 90rb" may be two people.
      return subject.hasVerb || expense.item ? { carry: { key: payer, kind: "subject" } } : { endsCarry: true };
    }
    return null;
  }

  refuse(text, reason) {
    this.skip(this.line, reason);
    return { endsCarry: false, text };
  }

  // Take "tanpa Rina", "buat Andi sama Budi", "dibayar Budi", "Rina ga ikut" and "berdua" out of the words.
  takeModifiers(tokens, isAfter = false) {
    const found = { rest: [], payers: [], only: [], without: [], count: null };
    for (let index = 0; index < tokens.length;) {
      const word = cleanWord(tokens[index]);
      const next = cleanWord(tokens[index + 1] ?? "");
      const namesAt = (from, acceptsNew = false, acceptsShort = false) => {
        while (from < tokens.length && (cleanWord(tokens[from]) === "" || /^(?:sama|ama|oleh|dulu|dl|dari|pake|pakai|uang|duit|si|by)$/.test(cleanWord(tokens[from])))) from++;
        const { names, used } = takeNames(tokens.slice(from), this.known, { acceptsNew, acceptsShort });
        return { names, end: from + used };
      };
      if (EXCEPT.test(word)) {
        const { names, end } = namesAt(index + 1, /^\p{Lu}/u.test(tokens[index + 1] ?? ""), true);
        if (names.length > 0) {
          found.without.push(...names);
          index = end;
          continue;
        }
      } else if (PAID_BY.test(word)) {
        const { names, end } = namesAt(index + 1, true);
        found.payers.push(...names);
        index = names.length > 0 ? end : index + 1;
        continue;
      } else if (/^(?:yang|yg)$/.test(word) && VERBS.has(next) && (isAfter || index > 0)) {
        const { names, end } = namesAt(index + 2);
        if (names.length > 0) {
          found.payers.push(...names);
          index = end;
          continue;
        }
      } else if (FOR.test(word)) {
        if (/^(?:semua|semuanya|bareng|bersama|rame|ramerame)$/.test(next)) {
          index += 2;
          continue;
        }
        const { names, end } = namesAt(index + 1, /^\p{Lu}/u.test(tokens[index + 1] ?? "") && index + 2 >= tokens.length, true);
        if (names.length > 0) {
          found.only.push(...names);
          index = end;
          continue;
        }
      } else if (COUNT_WORDS.has(word) || (/^\d{1,2}$/.test(word) && /^(?:orang|org)$/.test(next))) {
        found.count = COUNT_WORDS.get(word) ?? Number(word);
        if (FOR.test(cleanWord(found.rest.at(-1) ?? "")) || /^(?:dibagi|bagi)$/.test(cleanWord(found.rest.at(-1) ?? ""))) found.rest.pop();
        index += COUNT_WORDS.has(word) ? 1 : 2;
        const { names, end } = namesAt(index); // "berdua sama Budi": the payer and Budi
        if (names.length === found.count || names.length === found.count - 1) {
          found.only.push(...names);
          found.isWithPayer = names.length < found.count;
          index = end;
        }
        continue;
      } else {
        const { names, end } = namesAt(index);
        const then = cleanWord(tokens[end] ?? "");
        const last = cleanWord(tokens[end + 1] ?? "");
        if (names.length > 0 && IS_NOT.test(then) && JOIN_VERB.test(last)) {
          found.without.push(...names);
          index = end + 2;
          continue;
        }
        if (names.length > 0 && isAfter && /^(?:yang|yg)$/.test(then) && VERBS.has(last)) {
          found.payers.push(...names);
          index = end + 2;
          continue;
        }
      }
      found.rest.push(tokens[index]);
      index++;
    }
    return found;
  }

  // Who the piece starts with: "Andi beli", "aku udah bayar", "Mbul nalangin".
  takeSubject(tokens, after, hasPayer) {
    let index = 0;
    const skipFillers = () => {
      while (index < tokens.length && isFiller(tokens[index])) index++;
    };
    const lead = tokens.findIndex((token) => !isFiller(token) && !STOP_WORDS.has(cleanWord(token))); // "siap, aku ..."
    if (lead > 0 && takeNames(tokens.slice(lead), this.known).used > 0) index = lead;
    skipFillers();
    let names = [];
    const taken = takeNames(tokens.slice(index), this.known);
    if (taken.used > 0) {
      names = taken.names;
      index += taken.used;
    } else if (tokens.length > index + 1 && mayBeName(tokens[index])) {
      let verb = index + 1;
      while (verb < tokens.length && isFiller(tokens[verb])) verb++;
      if (VERBS.has(cleanWord(tokens[verb] ?? "")) && !(hasPayer && verb > index + 1)) {
        names = [tokens[index]];
        index++;
      }
    }
    skipFillers();
    const verb = cleanWord(tokens[index] ?? "");
    const hasVerb = VERBS.has(verb);
    if (hasVerb) index++;
    skipFillers();
    const rest = tokens.slice(index);
    const target = [...rest, "¤", ...after].filter((token) => !isFiller(token));
    const toPerson = cleanWord(target[0]) === "ke" || (REPAY_VERB.test(verb) && target[0] !== "¤" && takeNames(target.slice(0, 2), this.known).used > 0)
      || target.some((token, place) => cleanWord(token) === "ke" && takeNames(target.slice(place + 1), this.known).used > 0);
    const isEmptyTransfer = /^(?:tf|transfer|trf)$/.test(verb) && trimWords([...rest, ...after]).length === 0;
    return { names, rest, hasVerb, isRepayment: toPerson || isEmptyTransfer };
  }

  findPerson(words) {
    for (let index = 0; index < words.length; index++) {
      const word = cleanWord(words[index]);
      if (TITLES.has(word) && !takeNames(words.slice(index), this.known).used) continue;
      const { names, used } = takeNames(words.slice(index), this.known);
      if (names.length > 0) return { name: names[0], index, length: used };
    }
    return null;
  }

  // "Sate 90rb": a thing, or somebody called Sate?
  unknownPerson(item, origin, carry) {
    const [first, second] = item.split(" ");
    if (!origin && second && mayBeName(first) && ITEM_WORDS.has(cleanWord(second))) return first; // "Memet arang 35rb"
    if (origin !== "subject" && origin !== "by" && isShortOfKnown(first, this.known) && (!second || ITEM_WORDS.has(cleanWord(second)))) return first; // "Rin 15rb" below "Rina: ..."
    if (!/^\p{L}+$/u.test(item) || !mayBeName(item)) return null;
    if (!origin) return item;
    return origin === "carry" && carry?.kind === "subject" && /^\p{Lu}/u.test(item) ? item : null;
  }

  // --- questions about one expense ---

  // "bensin 300rb Budi": paid by Budi, or for Budi? One answer for the whole note.
  isTailPayer(name) {
    const answer = this.answers["tail|payer"];
    if (answer) return answer === "yes";
    this.ask({ key: "tail|payer", kind: "tail", text: `Nama di belakang harga, seperti ${readName(name).name} di sini, itu yang bayar?`,
      options: [{ label: "Ya, yang bayar", value: "yes" }, { label: "Bukan", value: "no" }], line: this.line });
    return false;
  }

  askPayer(expense, { suspect, unknown, fallback }) {
    const key = suspect || unknown ? `payer|${expense.key}` : `payer|${this.lineKey}`;
    const answer = this.answers[key];
    if (typeof answer === "string" && answer.startsWith("@")) {
      expense.payer = this.person(answer.slice(1));
      expense.item = expense.item.split(" ").slice(1).join(" ");
      return;
    }
    if (answer) {
      expense.payer = this.person(answer);
      return;
    }
    if (this.edits[expense.key]?.payer) return;
    expense.payer = null;
    const what = expense.item ? `“${expense.item}”` : "yang ini";
    const question = this.ask({ key, kind: "payer", items: [], first: [suspect && this.person(suspect), fallback].filter(Boolean), unknown, line: expense.line, options: [], field: "name" });
    question.items.push(what);
    question.expenseKeys = [...(question.expenseKeys ?? []), expense.key];
    if (question.line !== expense.line) question.line = `${question.line}, ${expense.line}`;
  }

  askAmount(expense, amount) {
    const key = `amount|${expense.key}`;
    const answer = this.answers[key];
    if (answer === "each") {
      expense.each = amount.each;
      return;
    }
    if (answer === "skip") {
      expense.isDropped = true;
      this.forgetPayer(expense);
      this.skip(expense.line, "", false);
      return;
    }
    if (Number.isInteger(answer) && answer > 0) {
      expense.amount = answer;
      return;
    }
    const options = [...new Set(amount.options)].map((value) => ({ label: formatRupiah(value), value }));
    if (amount.each) {
      options[0].label = `${formatRupiah(amount.each)} semuanya`;
      options.push({ label: `${formatRupiah(amount.each)} tiap orang`, value: "each" });
    }
    options.push({ label: "Bukan harga", value: "skip" });
    this.ask({ key, kind: "amount", text: `Berapa harga ${expense.item ? `“${expense.item}”` : "yang ini"}?`, options, field: "amount", line: this.line });
  }

  // What is no price has no payer either.
  forgetPayer({ key }) {
    for (const [id, question] of this.questions) {
      const index = question.expenseKeys?.indexOf(key) ?? -1;
      if (index < 0) continue;
      question.expenseKeys.splice(index, 1);
      question.items.splice(index, 1);
      if (question.items.length === 0) this.questions.delete(id);
    }
  }

  askCounts(expense) {
    const key = `counts|${expense.key}`;
    const answer = this.answers[key];
    if (answer === "yes") return;
    if (answer === "no") {
      expense.isDropped = true;
      for (const other of ["payer", "amount"]) this.questions.delete(`${other}|${expense.key}`);
      this.skip(expense.line, "Tidak dihitung.", false);
      return;
    }
    expense.isPlan = true;
    this.ask({ key, kind: "counts", text: "Yang ini sudah dibayar?", options: [{ label: "Sudah, hitung", value: "yes" }, { label: "Belum, lewati", value: "no" }], line: this.line });
  }

  askOnlyFor(expense, inside) {
    const key = `scope|${expense.key}`;
    const answer = this.answers[key];
    const person = this.person(inside.name, { isPassing: true });
    if (answer === "one") expense.forOne = inside.name;
    if (answer) return;
    const name = this.people.get(person).name;
    this.ask({ key, kind: "scope", text: `Ini dibagi semua orang, atau cuma buat ${name}?`, options: [{ label: "Semua orang", value: "all" }, { label: `Cuma ${name}`, value: "one" }], line: this.line });
  }

  // "ayam 180rb, arang 35rb tanpa Rina": the last one, or both?
  askScope(made) {
    const last = made.at(-1);
    if (made.length < 2 || !last.isMarkedAfter || made.slice(0, -1).some((expense) => expense.hasMarks || expense.payer !== last.payer)) return;
    const key = `scope|${this.lineKey}`;
    const answer = this.answers[key];
    if (answer === "all") for (const expense of made) Object.assign(expense, { only: last.only, without: last.without });
    if (answer) return;
    this.ask({ key, kind: "scope", text: `${last.only ? "Yang disebut di akhir" : "“Tanpa” di akhir"} itu untuk ${last.item || "yang terakhir"} saja, atau semuanya?`,
      options: [{ label: `${capital(last.item || "yang terakhir")} saja`, value: "last" }, { label: "Semuanya", value: "all" }], line: this.line });
  }

  // --- at the end ---

  finish() {
    for (const name of this.added) this.person(name, { isAdded: true });
    for (const [sender, line] of this.senders) {
      this.sender = null;
      const read = PHONE.test(sender) ? { key: sender } : readName(sender);
      if (read && !this.people.has(this.resolve(read.key)) && !(PHONE.test(sender) && this.answers[`who|${sender}`])) this.askJoins(sender, line);
    }
    for (const { name, line } of this.mentioned) if (!this.people.has(this.resolve(readName(name).key))) this.askJoins(name, line);
    const payments = this.payments.finish();
    if (this.listKeys) this.together.push(this.listKeys);
    this.askShort();
    this.askSame();
    for (const [key, question] of [...this.questions].filter(([, { kind }]) => kind === "short")) { // last: whether Rina is Rini comes first
      this.questions.delete(key);
      this.questions.set(key, question);
    }
    const people = [...this.people.values()].map((person) => ({
      key: person.key, name: this.displayName(person), isAdded: Boolean(person.isAdded),
    }));
    const keys = people.map(({ key }) => key);
    const expenses = this.expenses.map((expense) => this.share(expense, keys));
    this.applyExclusions(expenses, keys);
    for (const expense of expenses) this.applyEdits(expense, keys);
    this.askCount(people);
    this.checkTotals(expenses);
    const questions = [...this.questions.values()].map((question) => {
      if (question.kind === "payer") return this.writePayerQuestion(question, people);
      return question.kind === "from" || question.kind === "to" ? this.payments.writeQuestion(question, people) : question;
    });
    this.readIgnored();
    return {
      people, questions, payments, unread: this.unread,
      isComplete: questions.length === 0 && !this.unread.some(({ matters }) => matters) && payments.every(({ isCounted, isSame }) => isCounted || isSame),
      expenses: expenses.map(({ key, line, item, payer, amount, sharers, isPlan }) => ({
        key, line, item, payer, amount, sharers, isCounted: payer !== null && amount !== null && sharers.length > 0 && !isPlan,
      })),
    };
  }

  share(expense, keys) {
    const sharers = keys.filter((key) => (!expense.only || expense.only.includes(key)) && !expense.without.includes(key));
    return { ...expense, sharers, amount: expense.each ? expense.each * sharers.length : expense.amount };
  }

  applyExclusions(expenses, keys) {
    for (const { people, item, text } of this.exclusions) {
      const matching = expenses.filter((expense) => !item || isSameThing(expense.item, item));
      if (matching.length === 0) this.skip(text, `“${item}” tidak ketemu di catatan.`);
      for (const expense of matching) expense.sharers = expense.sharers.filter((key) => !people.includes(key));
    }
  }

  applyEdits(expense, keys) {
    const edit = this.edits[expense.key];
    if (edit?.payer && keys.includes(this.resolve(edit.payer))) expense.payer = this.resolve(edit.payer);
    const taps = edit?.sharers ?? {};
    expense.sharers = keys.filter((key) => taps[key] ?? expense.sharers.includes(key));
    if (expense.sharers.length === 0 && keys.length > 0) this.skip(expense.line, "Tidak ada yang ikut membayar ini.");
    const key = `sharers|${expense.key}`;
    if (!expense.count || expense.only || expense.sharers.length === expense.count || this.answers[key]) return;
    this.ask({ key, kind: "sharers", text: `“${expense.item || "Yang ini"}” buat ${expense.count} orang, siapa saja? Ketuk namanya di baris itu.`,
      options: [{ label: `Semua, ${keys.length} orang`, value: "all" }], line: expense.line });
  }

  isAnswered = (a, b) => Boolean(this.answers[`same|${a}|${b}`] ?? this.answers[`same|${b}|${a}`]);

  // "Rin", with a Rina and a Rini in the note: one question for all of them. The
  // answer is kept per pair, so a Rinto who comes later is asked about alone.
  askShort() {
    this.shortPairs = new Set();
    const people = [...this.people.values()].filter(({ isUnnamed, isSecond }) => !isUnnamed && !isSecond);
    const senders = [...this.senders.keys()].map((sender) => this.resolve(readName(sender)?.key ?? ""));
    const apart = [...this.together, ...this.apart, ...this.payments.pairs(), senders];
    const findLong = (short, isIntroduced) => people.filter(({ key: long }) => isWorthAsking(short, long, isIntroduced)
      && !(long.startsWith(`${short} `) && this.sameNames.isOpen(short))
      && !this.isAnswered(short, long)
      && !apart.some((keys) => keys.includes(short) && keys.includes(long)));
    const ask = (short, name, line, candidates) => {
      const decide = (chosen) => Object.fromEntries(candidates.map(({ key }) => [`same|${key}|${short}`, key === chosen ? "yes" : "no"]));
      const names = candidates.map((person) => this.displayName(person));
      this.ask({ key: `short|${short}`, kind: "short", line, text: `${name} itu ${names.join(", ")}${names.length > 1 ? "," : ""} atau orang lain?`,
        options: [...candidates.map(({ key }, index) => ({ label: names[index], value: key, answers: decide(key) })), { label: "Orang lain", value: "", answers: decide(null) }] });
      for (const { key } of candidates) this.shortPairs.add(pairOf(short, key));
    };
    for (const [id, { kind, name, line }] of this.questions) { // "Rin ikut patungan?" comes after who Rin is
      const short = kind === "joins" && readName(name)?.key;
      const candidates = short ? findLong(short, false) : [];
      if (candidates.length === 0) continue;
      this.questions.delete(id);
      ask(short, readName(name).name, line, candidates);
    }
    for (const person of people) {
      const candidates = findLong(person.key, person.isIntroduced);
      const isAskedAsSame = candidates.length === 1 && areAlike(person.key, candidates[0].key); // "Rina dan Rinaa orang yang sama?"
      if (candidates.length > 0 && !isAskedAsSame) ask(person.key, this.displayName(person), person.line, candidates);
    }
  }

  // A tap on "Abaikan" is for this line with this reason.
  readIgnored() {
    const counts = new Map();
    for (const part of this.unread) {
      const id = `ignore|${part.text}|${part.reason}`;
      counts.set(id, (counts.get(id) ?? 0) + 1);
      part.key = `${id}|${counts.get(id)}`;
      if (part.matters && this.answers[part.key] === "yes") Object.assign(part, { matters: false, reason: "Kamu abaikan." });
    }
  }

  askSame() {
    const list = [...this.people.values()].filter(({ isUnnamed }) => !isUnnamed);
    list.forEach((first, index) => {
      for (const second of list.slice(index + 1)) {
        const isTitled = second.key === `${second.title} ${first.key}`;
        if (!isTitled && !areAlike(first.key, second.key)) continue;
        if (this.sameNames.isOpen(first.key) && first.key.split(" ")[0] === second.key.split(" ")[0]) continue; // that question comes first
        if (this.shortPairs.has(pairOf(first.key, second.key))) continue;
        if (this.together.some((keys) => keys.includes(first.key) && keys.includes(second.key))) continue;
        const key = `same|${first.key}|${second.key}`;
        if (this.isAnswered(first.key, second.key)) continue;
        const nameOf = (person, other) => (person.title && (isTitled || !person.hasBare) ? `${capital(person.title)} ${person.name}` : person.name) || other;
        this.ask({ key, kind: "same", text: `${nameOf(first)} dan ${nameOf(second)} orang yang sama?`, options: [{ label: "Ya, sama", value: "yes" }, { label: "Beda orang", value: "no" }, ...this.thingOption(first.key, second.key)] });
      }
    });
  }

  // "Budi" and "Budi lakban": it may be no name at all.
  thingOption(first, second) {
    const key = [first, second].some((one) => !one.includes(" ")) ? this.sameNames.maybeThing(first, second) : null;
    return key ? [{ label: `${readName(key.split(" ").slice(1).join(" ")).name} itu barang`, value: "thing", answers: { [`tag|${key}`]: "thing" } }] : [];
  }

  askCount(people) {
    for (const { count, text } of this.counts) {
      if (count === people.length || this.answers[`count|${count}`] === people.length) continue;
      this.ask({ key: `count|${count}`, kind: "count", line: text, field: count > people.length ? "name" : null,
        text: count > people.length ? `Katanya ${count} orang, namanya baru ${people.length}. Siapa lagi?` : `Katanya ${count} orang, tapi namanya ada ${people.length}. Sudah benar?`,
        options: [{ label: `Memang ${people.length} orang`, value: people.length }] });
    }
  }

  checkTotals(expenses) {
    const sum = expenses.reduce((total, { amount }) => total + (amount ?? 0), 0);
    for (const { value, text } of this.totals ?? []) {
      if (value === sum) this.skip(text, "Cocok dengan hitungan di sini.", false);
      else this.skip(text, `Di sini hitungannya ${formatRupiah(sum)}. Ada yang belum ditulis?`);
    }
  }

  writePayerQuestion({ first, unknown, items, ...question }, people) {
    const ordered = [...people.filter(({ key }) => first.includes(key)), ...people.filter(({ key }) => !first.includes(key))];
    const options = ordered.map(({ name }) => ({ label: name, value: name }));
    if (unknown) options.unshift({ label: `${capital(unknown)} itu orangnya`, value: `@${capital(unknown)}` });
    return { ...question, text: `Siapa yang bayar ${items.join(" dan ")}?`, options };
  }
}

const pairOf = (a, b) => [a, b].sort().join("|");
const YES_NO = [{ label: "Ya, ikut", value: "yes" }, { label: "Tidak", value: "no" }];
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

// Without the small words around the item: "udah beli ayam ya" is "ayam".
function trimWords(tokens) {
  const words = [...tokens];
  const isEdge = (token) => isFiller(token) || JOINERS.has(cleanWord(token));
  while (words.length > 0 && (isEdge(words[0]) || VERBS.has(cleanWord(words[0])) || /^(?:buat|untuk|utk|bwt|di|sebesar|senilai)$/.test(cleanWord(words[0])))) words.shift();
  while (words.length > 0 && (isEdge(words.at(-1)) || /^(?:buat|untuk|di|dari|kak|guys|gaes)$/.test(cleanWord(words.at(-1))))) words.pop();
  return words;
}

function isSameThing(item, word) {
  const parts = (text) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((part) => part.length > 1);
  const alike = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));
  const words = parts(word);
  return words.length > 0 && words.every((part) => parts(item).some((other) => alike(part, other)));
}
