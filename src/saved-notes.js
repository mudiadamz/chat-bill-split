// The note as it is kept on the phone. Anything damaged is left out.
const KEY = "chat-bill-split";
const EMPTY = { text: "", answers: {}, people: [], edits: {}, sent: [], isRounded: false, hasAddress: true };

export const createNotes = () => structuredClone(EMPTY);

export function loadNotes(storage) {
  try {
    const saved = JSON.parse(storage?.getItem(KEY) ?? "null");
    if (!saved || typeof saved.text !== "string") return createNotes();
    const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
    return {
      text: saved.text,
      answers: isRecord(saved.answers) ? saved.answers : {},
      people: Array.isArray(saved.people) ? saved.people.filter((name) => typeof name === "string") : [],
      edits: isRecord(saved.edits) ? Object.fromEntries(Object.entries(saved.edits).filter(([, edit]) => isRecord(edit))) : {},
      sent: Array.isArray(saved.sent) ? readTicks(saved.sent) : [], // not there before v0.2.0
      isRounded: saved.isRounded === true,
      hasAddress: saved.hasAddress !== false,
    };
  } catch {
    return createNotes();
  }
}

const isCount = (value) => Number.isInteger(value) && value > 0;

function readTicks(list) {
  const ids = new Set();
  return list.flatMap((tick) => {
    const texts = [tick?.from, tick?.to, tick?.fromName, tick?.toName];
    if (!texts.every((text) => typeof text === "string" && text) || tick.from === tick.to || !isCount(tick.id) || ids.has(tick.id) || !isCount(tick.amount)) return [];
    ids.add(tick.id);
    const [from, to, fromName, toName] = texts;
    const rounding = Number.isInteger(tick.rounding) && tick.rounding < tick.amount ? tick.rounding : 0;
    return [{ id: tick.id, from, to, fromName, toName, amount: tick.amount, rounding, seen: isCount(tick.seen) ? tick.seen : 0 }];
  });
}

/**
 * "Sudah ditransfer" was tapped. It is kept as a fact with names and an amount,
 * whatever happens to the note. `seen` is how many payments between these two the
 * note held then: one that appears later may be the same money.
 */
export function addTick(sent, { fromKey, toKey, from, to, amount, exact }, payments) {
  const seen = payments.filter((payment) => payment.isCounted && !payment.isTicked && payment.from === fromKey && payment.to === toKey).length;
  const id = Math.max(0, ...sent.map((tick) => tick.id)) + 1;
  return [...sent, { id, from: fromKey, to: toKey, fromName: from, toName: to, amount, rounding: amount - exact, seen }];
}

export const removeTick = (sent, id) => sent.filter((tick) => tick.id !== id);

/** What was typed before the page was ready goes under the note that was kept, never instead of it. */
export function addEarlyText(kept, early) {
  if (early.trim() === "" || early.trim() === kept.trim()) return kept; // the same: the browser filled the box in again
  return kept.trim() === "" ? early : `${kept.trimEnd()}\n${early}`;
}

/** Says whether it was kept. */
export function saveNotes(storage, notes) {
  try {
    const isEmpty = !notes.text.trim() && notes.people.length === 0 && notes.sent.length === 0;
    if (isEmpty) storage.removeItem(KEY);
    else storage.setItem(KEY, JSON.stringify(notes));
    return true;
  } catch {
    return false;
  }
}

/** An option can settle more than one question: "Rin is Rini" also says that Rin is not Rina. */
export function addAnswer(answers, { key, options }, value) {
  const option = options.find((other) => other.value === value);
  return { ...answers, ...(option?.answers ?? { [key]: value }) };
}
