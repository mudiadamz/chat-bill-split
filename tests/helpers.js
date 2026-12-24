import { readNotes } from "../src/read-notes.js";

/** Expenses as short strings: "Andi | ayam | 180000 | Andi,Budi". "?" is what is still asked. */
export function rows(text, options) {
  const { expenses, people } = readNotes(text, options);
  const nameOf = (key) => people.find((person) => person.key === key)?.name ?? "?";
  return expenses.map((expense) => [
    nameOf(expense.payer), expense.item, expense.amount ?? "?",
    expense.sharers.length === people.length ? "all" : expense.sharers.map(nameOf).join(","),
  ].join(" | "));
}

export const names = (text, options) => readNotes(text, options).people.map((person) => person.name);
export const questions = (text, options) => readNotes(text, options).questions;
export const kinds = (text, options) => questions(text, options).map((question) => question.kind);

/** Counted payments as short strings: "Dodi > Andi 50000". */
export function paid(text, options) {
  const { payments, people } = readNotes(text, options);
  const nameOf = (key) => people.find((person) => person.key === key).name;
  return payments.filter(({ isCounted }) => isCounted).map(({ from, to, amount }) => `${nameOf(from)} > ${nameOf(to)} ${amount}`);
}
