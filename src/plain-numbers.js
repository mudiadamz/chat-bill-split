// Numbers that are no price: "bakar2", "31 Des", "31/12", "tahun baru 2027".
import { SLANG, UNITS } from "./chat-receipt/amounts.js";

// "goceng2" and "50 ribu2" are amounts said twice, so they are not taken out.
const IS_AMOUNT = `(?:${[...SLANG.keys(), ...UNITS.keys(), "seribu", "sejuta", "seratus"].join("|")})2`;
const TWICE = `(?!${IS_AMOUNT})\\p{L}{2,}2(?:nya|an|in|ku|mu|lah)?(?![\\p{L}\\p{N}])`;

const DAY = "(?:0?[1-9]|[12]\\d|3[01])";
// 2000 and 2050 are left out: somebody may well have paid that.
const YEAR = "(?:199\\d|20(?!00|50)\\d{2})";
// "Mei 2027" and "Juli 2027" without a day may be a person with an amount.
const MONTH = "jan(?:uari)?|feb(?:ruari)?|mar(?:et)?|apr(?:il)?|jun(?:i)?|agu(?:stus)?|agt|ags|agust|aug(?:ust)?|sept?(?:ember)?|okt(?:ober)?|oct(?:ober)?|nov(?:ember)?|des(?:ember)?|dec(?:ember)?";
const ANY_MONTH = `(?:${MONTH}|mei|juli?)(?!\\p{L})`;
const TO = "\\s*(?:[-–—]|s\\/d|sd|sampai)\\s*";
const NO_MORE = "(?![\\p{L}\\p{N}]|[.,/]\\d)";
const DATES = [
  `(?:(?:tgl|tanggal)\\.?\\s*)?${DAY}(?:${TO}${DAY})?[\\s-]*${ANY_MONTH}(?:[\\s-]*${YEAR}|\\s*['’]\\d{2})?`,
  `(?:tgl|tanggal)\\.?\\s*${DAY}(?:[/.-]\\d{1,2}(?:[/.-]\\d{2,4})?)?`,
  `(?!(?:1\\/[234]|2\\/3|3\\/4)(?![\\d/]))${DAY}\\/(?:1[0-2]|0?[1-9])(?:\\/(?:\\d{4}|\\d{2}))?`, // but "1/2" is a half
  `${DAY}([.-])(?:1[0-2]|0?[1-9])\\2\\d{4}`,
  `(?:${MONTH})\\s*(?:${YEAR}|['’]\\d{2})`,
  `(?:(?:tahun|taun|thn)(?:\\s+baru(?:an)?)?|new\\s+year)\\s+${YEAR}(?:\\s*[/-]\\s*${YEAR})?`,
].map((date) => `${date}${NO_MORE}`);
const START = "(^|[^\\p{L}\\p{N}.,/])";
const DATE = new RegExp(`${START}(?:${DATES.join("|")})`, "giu");
const PLAIN = new RegExp(`${START}(?:${TWICE})`, "giu");
const YEARS = new RegExp(`${START}${YEAR}${NO_MORE}`, "gu");

const HIDDEN = "\0";
const hide = (text, pattern) => text.replace(pattern, (whole, before) => before + HIDDEN.repeat(whole.length - before.length));

/** The same text, as long as it was, with "\0" where a date stood. */
export const hideDates = (text) => hide(text, DATE);

/** Whether a number is left that may be an amount. */
export const hasOpenNumber = (text, { hasYear = false } = {}) => {
  const left = hide(hideDates(text), PLAIN);
  return /\d/.test(hasYear ? hide(left, YEARS) : left);
};

export const isYear = (value) => new RegExp(`^${YEAR}$`).test(String(value));

// "Liburan Bali 2027": a year without "tahun" is one beside a word for an occasion.
const OCCASION = /(?:^|[^\p{L}])(?:acara|liburan|libur|trip|tahun|taun|bukber|reuni|arisan|ultah|camping|kemah|lebaran|natal|puasa|ramadan|ramadhan|gathering|outing|touring|piknik|pesta|party|nye|mudik|(\p{L}{3,})(?:-\1|2))(?:an)?(?![\p{L}\p{N}])/iu;
export const namesOccasion = (text) => OCCASION.test(text);
