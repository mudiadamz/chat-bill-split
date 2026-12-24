// The questions, a few at a time, each with one-tap answers and sometimes a field.
import { byId, element } from "./chat-receipt/dom.js";
import { findMoney } from "./money.js";

const AT_ONCE = 3;

export function showQuestions(questions, onanswer) {
  const list = byId("question-list");
  byId("questions").hidden = questions.length === 0;
  const signature = JSON.stringify(questions);
  if (list.dataset.signature === signature) return; // keep what is being typed in a field
  list.dataset.signature = signature;
  list.replaceChildren(...questions.slice(0, AT_ONCE).map((question) => showQuestion(question, onanswer)));
  const more = questions.length - AT_ONCE;
  byId("questions-more").textContent = more > 0 ? `Masih ada ${more} lagi setelah ini.` : "";
}

function showQuestion(question, onanswer) {
  const { text, line, options, field } = question;
  return element("li", {},
    ...(line ? [element("span", { className: "quote", textContent: line })] : []),
    element("p", { className: "ask", textContent: text }),
    ...(options.length > 0 ? [element("div", { className: "choices" }, ...options.map(({ label, value }) => element("button", {
      type: "button", className: "choice", textContent: label, onclick: () => onanswer(question, value),
    })))] : []),
    ...(field ? [showField(question, onanswer)] : []));
}

function showField(question, onanswer) {
  const isAmount = question.field === "amount";
  const label = isAmount ? "Tulis harganya, misalnya 180rb" : "Tulis namanya";
  const problem = element("p", { className: "small", role: "status" });
  const input = element("input", { type: "text", autocomplete: "off", maxLength: 24, placeholder: label, "aria-label": label });
  return element("div", {}, element("form", {
    className: "answer",
    onsubmit: (event) => {
      event.preventDefault();
      const value = isAmount ? readAmount(input.value) : input.value.trim();
      if (value) onanswer(question, value);
      else problem.textContent = isAmount ? "Tulis lengkap, misalnya 180rb atau 180.000." : "Namanya belum diisi.";
    },
  }, input, element("button", { className: "button small-button", textContent: "Oke" })), problem);
}

function readAmount(text) {
  const amounts = findMoney(`harga ${text}`);
  return amounts.length === 1 ? amounts[0].value : null;
}
