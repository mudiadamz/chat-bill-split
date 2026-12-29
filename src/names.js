// Names as people write them: "Kak Andi", "andi" and "ANDI" are one person.
import { COMMON_NAMES, ITEM_WORDS, JOINERS, ME, STOP_WORDS, TITLES, VERBS, FILLERS, COUNT_WORDS } from "./words.js";

const PUNCTUATION = /[^\p{L}\p{N}\s'.+-]/gu;

export const cleanWord = (word = "") => word.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}&+]/gu, "");

// "Budi RT1" is kept as one word of letters while a line is read: then its number is
// no price and "RT1" no item. These letters are not used in any Indonesian note.
const TAG = "\ua000";
const DIGITS = "\ua001\ua002\ua003\ua004\ua005\ua006\ua007\ua008\ua009\ua00a";

export const joinTag = (first, tag) => `${first}${TAG}${tag.replace(/\s+/g, TAG).replace(/\d/g, (digit) => DIGITS[digit])}`;
export const hasTag = (text) => text.includes(TAG);
/** The way it is shown and compared: "Budi RT1". */
export const showTags = (text) => (/[\ua000-\ua00a]/.test(text) ? text.replace(/\ua000/g, " ").replace(/[\ua001-\ua00a]/g, (letter) => DIGITS.indexOf(letter)) : text);

/** "A", "2", "B2", "RT1": says which one of two people it is, and is never a surname. */
export const isClearTag = (word) => /^(?:\p{L}|\d{1,2}|\p{L}{1,2}\d{1,2})$/u.test(word);

const MOST_WORDS = 6;
const LONGEST = 40; // as long as a sender may be: a cut name could become somebody else's

/** { title, key, name } of a written name, or null. */
export function readName(raw) {
  const words = showTags(raw).normalize("NFKC").replace(PUNCTUATION, " ").replace(/[.\s-]+$/, "").trim().split(/\s+/).filter(Boolean).slice(0, MOST_WORDS);
  let title = "";
  while (words.length > 1 && TITLES.has(cleanWord(words[0]))) title = TITLES.get(cleanWord(words.shift())) || title;
  if (words.length === 0) return null;
  const name = words.map(capitalize).join(" ").slice(0, LONGEST).trim();
  return { title, key: name.toLowerCase(), name };
}

function capitalize(word) {
  if (/^(?:\p{L}|rt|rw|ii|iii|iv|\p{L}{1,2}\d{1,2})$/iu.test(word)) return word.toUpperCase();
  const isPlain = word === word.toLowerCase() || (word === word.toUpperCase() && word.length > 2);
  return isPlain ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : word;
}

export const isKnownWord = (word) => ITEM_WORDS.has(word) || STOP_WORDS.has(word) || VERBS.has(word) || FILLERS.has(word)
  || JOINERS.has(word) || ME.has(word) || COUNT_WORDS.has(word);

export const split = (text) => text.replace(/([,&+])/g, " $1 ").trim().split(/\s+/).filter(Boolean);

/** A small word, or laughter, that says nothing about the money. */
export const isFiller = (token) => {
  const word = cleanWord(token);
  return word === "" || FILLERS.has(word) || /^(?:(?:ha|he|hi|wk|kw|xi)+[hkw]?|h{2,})$/.test(word);
};

/** A word that could be a nickname nobody has a list of. */
export const mayBeName = (raw) => {
  const word = cleanWord(raw);
  return /^\p{L}{2,14}$/u.test(word) && !isKnownWord(word) && !TITLES.has(word);
};

/** "Rin" for "Rina", "Ndi" for "Andi", "Rizky" for "Muhammad Rizky". Both are keys. */
export function isShortOf(short, long) {
  if (short.length < 2 || short.includes(" ") || short === long) return false;
  return long.split(" ").some((word) => word.startsWith(short) || word.endsWith(short));
}

/**
 * Whether to ask if `short` is `long`. Ani and Rani are simply two names. Andi and
 * Andika mostly are, so that is asked only when Andi is not in the note on his own.
 */
export function isWorthAsking(short, long, isIntroduced) {
  if (!isShortOf(short, long)) return false;
  if (!COMMON_NAMES.has(short)) return true;
  const words = long.split(" ");
  if (words.length > 1) return words.includes(short) || words[0].startsWith(short); // Tono is no Budi Hartono
  return long.startsWith(short) && !(isIntroduced && COMMON_NAMES.has(long));
}

export const isShortOfKnown = (raw, known) => mayBeName(raw) && [...known].some((key) => isShortOf(cleanWord(raw), key));

/**
 * The names at the start of `tokens`: { names, used }. `known` holds the keys of
 * people found so far. Joiners between names are taken along. `acceptsShort`
 * is for places where a name is likely: "buat Rin sama Dewi" when there is a Rina.
 */
export function takeNames(tokens, known, { acceptsNew = false, acceptsShort = false } = {}) {
  const names = [];
  let used = 0;
  let index = 0;
  while (index < tokens.length) {
    const word = cleanWord(tokens[index]);
    if (names.length > 0 && (JOINERS.has(word) || word === "")) {
      index++;
      continue;
    }
    const length = nameLength(tokens, index, known, acceptsNew || (acceptsShort && isShortOfKnown(tokens[index], known)));
    if (length === 0) break;
    names.push(tokens.slice(index, index + length).join(" "));
    index += length;
    used = index;
  }
  return { names, used };
}

function nameLength(tokens, index, known, acceptsNew) {
  const word = cleanWord(tokens[index]);
  if (!word) return 0;
  if (hasTag(word)) return 1;
  const next = cleanWord(tokens[index + 1] ?? "");
  if (TITLES.has(word) && next && !JOINERS.has(next) && (hasTag(next) || known.has(next) || COMMON_NAMES.has(next) || (word !== "teh" && word !== "ko" && word !== "ci" && mayBeName(next)))) return 2;
  for (const size of [3, 2]) {
    const phrase = tokens.slice(index, index + size).map(cleanWord);
    if (phrase.length === size && known.has(phrase.join(" "))) return size;
  }
  if (ME.has(word) || known.has(word)) return 1;
  if (COMMON_NAMES.has(word)) return 1;
  return acceptsNew && mayBeName(tokens[index]) ? 1 : 0;
}

/** Two names that may be one person: one letter apart, "Andi" and "Andi Wijaya", or "Budi S" and "Budi Santoso". */
export function areAlike(a, b) {
  if (a === b) return false;
  const [first, second] = [a, b].map((key) => key.split(" "));
  if (first.length > 1 && first.length === second.length && first.slice(0, -1).join(" ") === second.slice(0, -1).join(" ")) {
    const tags = [first.at(-1), second.at(-1)].sort((one, other) => one.length - other.length);
    if (tags.every(isClearTag)) return false; // "Budi A" and "Budi B"
    if (/^\p{L}$/u.test(tags[0])) return tags[1].startsWith(tags[0]);
  }
  if (a.startsWith(`${b} `) || b.startsWith(`${a} `)) return true;
  if (Math.min(a.length, b.length) < 4 || a[0] !== b[0]) return false;
  return isOneEditApart(a, b);
}

function isOneEditApart(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < Math.min(a.length, b.length) && a[start] === b[start]) start++;
  const restA = a.slice(start);
  const restB = b.slice(start);
  if (a.length === b.length) {
    const isSwap = restA.length > 1 && restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2);
    return restA.slice(1) === restB.slice(1) || isSwap;
  }
  return a.length > b.length ? restA.slice(1) === restB : restA === restB.slice(1);
}
