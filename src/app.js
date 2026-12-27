// The page: one box, everything else follows from what is in it.
import { ADDRESS } from "./address.js";
import { byId, copyText, element, openStorage } from "./chat-receipt/dom.js";
import { showQuestions } from "./question-view.js";
import { readNotes } from "./read-notes.js";
import { drawSummary } from "./summary-image.js";
import { formatRupiah } from "./rupiah.js";
import { addAnswer, addEarlyText, addTick, createNotes, loadNotes, removeTick, saveNotes } from "./saved-notes.js";
import { groupText, roundingText, summarize } from "./summary.js";

const EXAMPLE = `Yang ikut: Andi, Budi, Sari, Dodi, Rina
Andi: ayam 125rb, arang 35rb
Budi beli minuman 80rb
Sari bayar jagung sama sosis 140rb
Rina ga ikut minuman`;

const storage = openStorage();
const box = byId("notes");
let notes = loadNotes(storage);
let isExample = false; // not kept
let removed = null; // for "Batalkan"
let note = "";
let read = null;
let summary = null;
let pictureUrl = null;

function update(change, { isOwn = true } = {}) {
  Object.assign(notes, change);
  if (isOwn && "text" in change) isExample = false;
  if (!isExample && !saveNotes(storage, notes)) note = "Catatan tidak bisa disimpan di sini. Jangan tutup halamannya dulu, ya.";
  say("");
  byId("saved").hidden = true;
  render();
}

function render() {
  const hasNotes = hasSomething();
  showTop();
  byId("clear-all").hidden = !hasNotes;
  renderNotice();
  if (box.value !== notes.text) box.value = notes.text;
  fitBox();
  read = readNotes(notes.text, notes);
  summary = summarize(read, notes);
  byId("result").hidden = !hasNotes || (read.expenses.length === 0 && read.unread.length === 0 && read.questions.length === 0 && read.people.length === 0 && read.payments.length === 0);
  if (byId("result").hidden) return;
  showQuestions(read.questions, answer);
  renderTransfers();
  renderSent();
  renderUnread();
  renderPeople();
  renderExpenses();
  renderText();
}

const hasSomething = () => notes.text.trim() !== "" || notes.people.length > 0 || notes.sent.length > 0;
const showTop = () => document.body.classList.toggle("has-notes", hasSomething() && !box.matches(".is-first"));

function fitBox() {
  box.style.height = "auto"; // the height of `rows`, then more when lines are broken
  box.style.height = `${Math.min(box.scrollHeight + 4, 250)}px`;
}

function renderNotice() {
  byId("notice").hidden = !note && !isExample;
  byId("notice-text").textContent = note || "Ini contoh, belum catatanmu.";
  byId("undo").hidden = !removed;
}

const colorOf = (key) => `c${Math.max(read.people.findIndex((person) => person.key === key), 0) % 8}`;
const initialOf = (name) => [...name][0]?.toUpperCase() ?? "";
const dot = (key, name) => element("span", { className: `dot ${colorOf(key)}`, textContent: initialOf(name), "aria-hidden": "true" });
const who = (key, name) => element("span", { className: "who" }, dot(key, name), name);

function renderTransfers() {
  const { transfers, total, count, isComplete, isAllSent } = summary;
  const isDone = isAllSent && isComplete;
  byId("total").textContent = formatRupiah(total);
  byId("total-people").textContent = `dibagi ${count} orang`;
  byId("transfers-title").textContent = transfers.length > 0 ? "Tinggal transfer" : isDone ? "Beres" : "Siapa transfer ke siapa";
  const problems = [];
  if (read.questions.length > 0) problems.push("Hitungan ini belum pasti. Jawab dulu yang ditanya di atas, ya.");
  else if (!isComplete) problems.push("Ada tulisan yang belum ikut dihitung. Cek di bawah, ya.");
  if (count === 1 && total > 0) problems.push("Baru ada satu orang. Tulis juga siapa saja yang ikut.");
  byId("incomplete").hidden = problems.length === 0;
  byId("incomplete").textContent = problems.join(" ");
  const settled = isDone ? "Semua sudah lunas 🎉" : isAllSent ? "Belum ada lagi yang perlu ditransfer." : total === 0 ? "Belum ada harga yang bisa dihitung." : count === 1 ? "Belum ada yang bisa dibagi." : "Semua sudah pas, tidak ada yang perlu transfer.";
  byId("transfers").replaceChildren(...(transfers.length === 0
    ? [element("li", { className: isDone ? "settled done" : "settled", textContent: settled })]
    : transfers.map((transfer) => element("li", {},
      element("span", { className: "way" }, who(transfer.fromKey, transfer.from), element("span", { className: "arrow", textContent: "→", role: "img", "aria-label": "transfer ke" }), who(transfer.toKey, transfer.to)),
      element("span", { className: "amount", textContent: formatRupiah(transfer.amount) }),
      element("button", { type: "button", className: "tick-sent", textContent: "Sudah ditransfer", "aria-label": `Sudah ditransfer: ${describe(transfer)}`, onclick: () => markSent(transfer) })))));
  byId("round").setAttribute("aria-pressed", String(notes.isRounded));
  byId("round").parentElement.hidden = transfers.length === 0 && !notes.isRounded;
  byId("round-note").textContent = notes.isRounded ? roundingText(summary) : "";
}

const describe = ({ from, to, amount }) => `${from} ke ${to}, ${formatRupiah(amount)}`;

function renderSent() {
  const list = [...summary.sent, ...summary.notCounted];
  byId("sent").hidden = list.length === 0;
  byId("sent-list").replaceChildren(...list.map((payment) => {
    const isCounted = summary.sent.includes(payment);
    const detail = payment.reason ? `Tidak dihitung. ${payment.reason}` : payment.isTicked ? "" : "Dari catatan";
    return element("li", { className: isCounted ? "" : "not-counted" },
      element("span", { className: "mark", textContent: isCounted ? "✓" : "!", "aria-hidden": "true" }),
      element("div", {},
        element("p", {}, `${payment.from} → ${payment.to} `, element("b", { textContent: formatRupiah(payment.amount) })),
        ...(detail ? [element("p", { className: "detail", textContent: detail })] : [])),
      ...(payment.isTicked ? [element("button", { type: "button", className: "quiet", textContent: "Batalkan", "data-tick": payment.id, "aria-label": `Batalkan: ${describe(payment)}`, onclick: () => unmarkSent(payment) })] : []));
  }));
}

function markSent(transfer) {
  update({ sent: addTick(notes.sent, transfer, read.payments) });
  byId("sent-status").textContent = `Dicatat sudah ditransfer: ${describe(transfer)}.${summary.isAllSent && summary.isComplete ? " Semua sudah lunas." : ""}`;
  document.querySelector(`[data-tick="${notes.sent.at(-1).id}"]`)?.focus({ preventScroll: true });
}

function unmarkSent(payment) {
  update({ sent: removeTick(notes.sent, payment.id) });
  byId("sent-status").textContent = `Dibatalkan: ${describe(payment)}.`;
  byId("transfers").querySelector("button")?.focus({ preventScroll: true });
}

function renderUnread() {
  const ignore = ({ key, text }) => element("button", {
    type: "button", className: "quiet", textContent: "Abaikan", "aria-label": `Abaikan: ${text}`, onclick: () => update({ answers: addAnswer(notes.answers, { key, options: [] }, "yes") }),
  });
  const item = (part) => element("li", {}, part.text, ...(part.reason ? [element("span", { textContent: part.reason })] : []), ...(part.matters ? [ignore(part)] : []));
  const matters = read.unread.filter((part) => part.matters);
  const chatter = read.unread.filter((part) => !part.matters);
  byId("unread").hidden = matters.length === 0;
  byId("unread-list").replaceChildren(...matters.map(item));
  byId("chatter").hidden = chatter.length === 0;
  byId("chatter-count").textContent = String(chatter.length);
  byId("chatter-list").replaceChildren(...chatter.map(item));
}

function describeLeft(left) {
  if (left === 0) return element("p", { className: "left even", textContent: "Sudah pas" });
  return element("p", { className: `left ${left > 0 ? "gets" : "owes"}` }, element("small", { textContent: left > 0 ? "dapat balik" : "kurang" }), formatRupiah(Math.abs(left)));
}

function renderPeople() {
  const added = new Set(read.people.filter(({ isAdded }) => isAdded).map(({ key }) => key));
  byId("people").replaceChildren(...summary.balances.map(({ key, name, paid, share, sent, got, left }) => element("li", {},
    dot(key, name),
    element("div", {},
      element("p", { className: "name", textContent: name }),
      element("p", { className: "detail", textContent: [`Bagiannya ${formatRupiah(share)}`, paid > 0 && `sudah bayar ${formatRupiah(paid)}`, sent > 0 && `sudah transfer ${formatRupiah(sent)}`, got > 0 && `sudah terima ${formatRupiah(got)}`].filter(Boolean).join(", ") }),
      ...(added.has(key) ? [element("button", { type: "button", className: "quiet", textContent: "Hapus", "aria-label": `Hapus ${name}`, onclick: () => removePerson(key) })] : [])),
    describeLeft(left))));
}

function removePerson(key) {
  update({ people: notes.people.filter((name) => name.toLowerCase() !== key) });
}

function editExpense(key, change) {
  const edit = notes.edits[key] ?? {};
  update({ edits: { ...notes.edits, [key]: { ...edit, ...change, sharers: { ...edit.sharers, ...change.sharers } } } });
}

function renderExpenses() {
  const focused = document.activeElement?.dataset?.chip;
  byId("expenses").replaceChildren(...read.expenses.map((expense, index) => {
    const chip = (kind, { key, name }, isOn, onclick) => element("button", {
      type: "button", className: `chip ${kind}${kind === "sharer" && isOn ? ` ${colorOf(key)}` : ""}`, textContent: name, "aria-pressed": String(isOn), "data-chip": `${index}|${kind}|${key}`, onclick,
    });
    const toggle = (key, isOn) => {
      if (isOn && expense.sharers.length === 1) return say("Paling sedikit satu orang yang ikut.", expense.key);
      return editExpense(expense.key, { sharers: { [key]: !isOn } });
    };
    return element("li", {},
      element("p", { className: "expense-head" }, element("span", { textContent: capital(expense.item || "Tanpa keterangan") }), element("span", { textContent: expense.amount === null ? "Harganya?" : formatRupiah(expense.amount) })),
      element("p", { className: "chips-label", textContent: "Yang bayar" }),
      element("div", { className: "chips", role: "group", "aria-label": "Yang bayar" }, ...read.people.map((person) => chip("payer", person, person.key === expense.payer, () => editExpense(expense.key, { payer: person.key })))),
      element("p", { className: "chips-label", textContent: `Dibagi ke ${expense.sharers.length} orang` }),
      element("div", { className: "chips", role: "group", "aria-label": "Dibagi ke" }, ...read.people.map((person) => {
        const isOn = expense.sharers.includes(person.key);
        return chip("sharer", person, isOn, () => toggle(person.key, isOn));
      })),
      element("p", { className: "small", role: "status", "data-problem": expense.key }));
  }));
  if (focused) [...document.querySelectorAll("[data-chip]")].find((chip) => chip.dataset.chip === focused)?.focus({ preventScroll: true });
  byId("reset-answers").hidden = Object.keys(notes.answers).length === 0;
}

const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

function renderText() {
  byId("send-box").hidden = summary.total === 0 || summary.count < 2;
  if (byId("send-box").hidden) return;
  byId("has-address").checked = notes.hasAddress;
  // WhatsApp shows *this* in bold; so does the bubble.
  const parts = groupText(summary, notes).split(/\*([^*\n]+)\*/);
  byId("bubble").replaceChildren(...parts.map((part, index) => (index % 2 ? element("strong", { textContent: part }) : part)));
}

function say(text, expenseKey) {
  const place = expenseKey ? [...document.querySelectorAll("[data-problem]")].find(({ dataset }) => dataset.problem === expenseKey) : byId("message");
  place.textContent = text;
}

function answer(question, value) {
  if (question.kind === "count" && typeof value === "string") return addPerson(value);
  return update({ answers: addAnswer(notes.answers, question, value) });
}

function addPerson(name) {
  const clean = name.replace(/[^\p{L}\p{N}\s'.-]/gu, " ").replace(/\s+/g, " ").trim();
  if (clean) update({ people: [...notes.people, clean] });
}

function clearAll() {
  removed = isExample ? null : notes;
  notes = createNotes();
  isExample = false;
  note = removed ? "Catatannya sudah kosong." : "";
  update({});
  scrollTo(0, 0);
}

async function sendText() {
  const text = groupText(summary, notes);
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return;
    } catch (error) {
      if (error.name === "AbortError") return;
    }
  }
  await copy();
}

async function copy() {
  const isCopied = await copyText(groupText(summary, notes));
  say(isCopied ? "Teks disalin. Tinggal tempel di WhatsApp." : "Teksnya belum bisa disalin di sini. Tekan lama teksnya, lalu salin.");
}

async function makePicture({ isShared }) {
  const canvas = document.createElement("canvas");
  drawSummary(canvas, summary, ADDRESS);
  const blob = await new Promise((resolve, reject) => { canvas.toBlob((made) => (made ? resolve(made) : reject(new Error("no picture"))), "image/png"); });
  const file = new File([blob], "siapa-bayar-siapa.png", { type: "image/png" });
  if (isShared && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if (error.name === "AbortError") return;
    }
  }
  if (pictureUrl) URL.revokeObjectURL(pictureUrl);
  pictureUrl = URL.createObjectURL(blob);
  element("a", { href: pictureUrl, download: file.name }).click();
  byId("saved").src = pictureUrl;
  byId("saved").hidden = false;
  say("Gambar disimpan. Kalau tidak ketemu, tekan lama gambar di bawah ini.");
}

const picture = (options) => makePicture(options).catch(() => say("Gambarnya belum bisa dibuat di sini. Coba Salin teks, ya."));

// While the first note is being typed the box stays where it is.
box.addEventListener("focus", () => box.classList.toggle("is-first", !hasSomething()));
box.addEventListener("blur", () => {
  if (!box.classList.contains("is-first")) return;
  box.classList.remove("is-first");
  const before = byId("result").getBoundingClientRect().top;
  showTop(); // not render(): a new button under the finger would lose the tap that ended the typing
  fitBox();
  if (!byId("result").hidden) scrollBy(0, byId("result").getBoundingClientRect().top - before);
});
box.addEventListener("input", () => {
  removed = null;
  note = "";
  update({ text: box.value });
});
byId("try-example").addEventListener("click", () => {
  removed = null;
  note = "";
  isExample = true;
  notes = { ...createNotes(), hasAddress: notes.hasAddress };
  update({ text: EXAMPLE }, { isOwn: false });
  scrollTo(0, 0);
});
byId("clear-all").addEventListener("click", clearAll);
byId("undo").addEventListener("click", () => {
  notes = removed;
  removed = null;
  note = "";
  update({});
});
byId("round").addEventListener("click", () => update({ isRounded: !notes.isRounded }));
byId("reset-answers").addEventListener("click", () => update({ answers: {} }));
byId("has-address").addEventListener("change", (event) => update({ hasAddress: event.target.checked }));
byId("add-person").addEventListener("submit", (event) => {
  event.preventDefault();
  addPerson(byId("new-person").value);
  byId("new-person").value = "";
});
byId("send").addEventListener("click", sendText);
byId("copy").addEventListener("click", copy);
byId("send-picture").addEventListener("click", () => picture({ isShared: true }));
byId("save-picture").addEventListener("click", () => picture({ isShared: false }));

start();

function start() {
  // The page is seen before this script runs, so something may be typed already.
  const isTyping = document.activeElement === box;
  if (isTyping) box.classList.toggle("is-first", !hasSomething()); // its focus came before the listener
  const text = addEarlyText(notes.text, box.value);
  if (text === notes.text) render();
  else update({ text });
  if (isTyping) box.setSelectionRange(box.value.length, box.value.length);
  byId("try-example").classList.remove("is-waiting"); // last: a tap on it works from here on
}
