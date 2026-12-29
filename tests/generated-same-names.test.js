// Made-up notes in which people share a first name. Who is who is known before the
// note is written: the result is right, or something is still asked. Never wrong and complete.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readNotes } from "../src/read-notes.js";
import { addAnswer } from "../src/saved-notes.js";
import { settle } from "../src/settle.js";

const FIRST = ["Budi", "Andi", "Dewi", "Rizky"];
const TAGS = [["A", "B", "C", "S"], ["1", "2", "3", "4"], ["RT1", "RT2", "RT3", "RT4"], ["RT 1", "RT 2", "RT 05", "RT 11"], ["(kantor)", "(rumah)", "(kampus)", "(gym)"],
  ["Santoso", "Hartono", "Wijaya", "Saputro"], ["(kantor)", "B", "2", "Hartono"], ["", "S", "Santoso", "RT2"], ["", "Pratomo", "RT3", "A"]];
const KNOWN_THINGS = ["ayam", "arang", "es batu", "sate", "kopi"];
const UNKNOWN_THINGS = ["lakban", "terpal", "kembang gula", "cobek"];

function makeRandom(seed) {
  let state = seed;
  return (limit) => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    return (state >> 8) % limit;
  };
}

/** people: how each one is written; expenses: [{ payer: index, amount }]; things: tags that are really things. */
function makeNote(seed) {
  const random = makeRandom(seed * 7919);
  const first = FIRST[random(FIRST.length)];
  const isOnePerson = random(4) === 0;
  const tags = TAGS[random(TAGS.length)].slice(random(2)).slice(0, 2 + random(3));
  const people = isOnePerson ? [first] : tags.map((tag) => `${first} ${tag}`.trim());
  if (random(3) > 0) people.push("Tono");
  if (people.length < 2) people.push("Wulan");
  const things = isOnePerson ? [...KNOWN_THINGS, ...UNKNOWN_THINGS] : KNOWN_THINGS;
  const expenses = [];
  const lines = [];
  people.forEach((person, payer) => {
    const count = payer === 0 && isOnePerson ? 2 + random(2) : random(4) === 0 ? 0 : 1 + random(2);
    if (count === 0) lines.push([person, person, `${person} 0`, `${person} belum bayar`, `${person}: 0rb`][random(5)]);
    for (let index = 0; index < count; index++) {
      const amount = (10 + random(300)) * 1000;
      const thing = things[random(things.length)];
      const money = [`${amount / 1000}rb`, `Rp ${amount / 1000}.000`, `${amount / 1000}.000`][random(3)];
      lines.push([`${person} ${money}`, `${person}: ${money}`, `${person} ${thing} ${money}`, `${person}: ${thing} ${money}`, `${person} beli ${thing} ${money}`, `${thing} ${money} dibayar ${person}`][random(KNOWN_THINGS.includes(thing) ? 6 : 5)]);
      expenses.push({ payer, amount });
    }
  });
  for (let index = lines.length - 1; index > 0; index--) { // in any order
    const other = random(index + 1);
    [lines[index], lines[other]] = [lines[other], lines[index]];
  }
  const written = lines.join("\n");
  return { text: [written, written.toLowerCase(), written.toUpperCase()][random(3)], people, expenses, first, isOnePerson };
}

const sorted = (numbers) => [...numbers].sort((a, b) => a - b);
/** What everybody has left to get or to pay. Off by a rupiah when it does not divide. */
function leftOf(count, expenses) {
  return sorted(settle([...Array(count).keys()], expenses.map((expense) => ({ ...expense, sharers: [...Array(count).keys()] }))).balances.map(({ left }) => left));
}
function isRight(read, { people, expenses }) {
  if (read.people.length !== people.length) return false;
  const found = sorted(settle(read.people.map(({ key }) => key), read.expenses.filter(({ isCounted }) => isCounted)).balances.map(({ left }) => left));
  return leftOf(people.length, expenses).every((left, index) => Math.abs(left - found[index]) <= expenses.length);
}

/** Answers the way somebody who knows would. null: nothing here to say so. */
function answerTruly(question, { isOnePerson }) {
  const { kind, options, text } = question;
  if (kind === "names") return options[isOnePerson ? 1 : 0].value;
  if (kind === "same") return isOnePerson ? "yes" : "no";
  if (kind === "short") return isOnePerson ? options[0].value : "";
  return assert.fail(`${text}\n${question.line}`);
}

test("600 made-up notes with one first name for several people: right, or asked", () => {
  const seen = { complete: 0, asked: 0 };
  for (let seed = 1; seed <= 600; seed++) {
    const note = makeNote(seed);
    let read = readNotes(note.text);
    seen[read.isComplete ? "complete" : "asked"]++;
    let answers = {};
    for (let step = 0; read.questions.length > 0; step++) {
      assert.ok(step < 6, `asks on and on:\n${note.text}`);
      assert.equal(read.isComplete, false);
      const [question] = read.questions;
      answers = addAnswer(answers, question, answerTruly(question, note));
      read = readNotes(note.text, { answers });
    }
    assert.equal(read.isComplete, true, `${note.text}\n${JSON.stringify(read.unread)}`);
    assert.ok(isRight(read, note), `wrong and complete, seed ${seed}:\n${note.text}\n${JSON.stringify(read.people)}\n${JSON.stringify(answers)}`);
  }
  assert.ok(seen.complete > 150 && seen.asked > 150, JSON.stringify(seen));
});
