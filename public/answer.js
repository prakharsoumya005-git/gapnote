import { h, call, niceDate } from "./ui.js";
const app = document.getElementById("app");
const token = location.pathname.split("/")[2] ?? "";
let data, at = 0;

const put = (...kids) => app.replaceChildren(...kids);
const from = () => h("p", { className: "ask-from" }, h("b", {}, data.business), " is asking about ", h("b", {}, data.title), data.date && `, ${niceDate(data.date)}`);

function step() {
  if (at >= data.questions.length) return finish();
  const q = data.questions[at], last = at === data.questions.length - 1;
  const err = h("p", { className: "error", role: "alert" });
  let picked = q.answer;
  const next = h("button", { className: "btn big", type: "submit" }, last ? "Send" : "Next");
  let field;
  if (q.type === "yes_no") {
    const [, yn = "", more = ""] = /^(Yes|No)(?:, ([\s\S]*))?$/.exec(q.answer) ?? [];
    picked = yn;
    const note = h("input", { id: "f", type: "text", value: more, maxLength: 900, placeholder: "Add a detail (optional)", "aria-label": "Add a detail" });
    const btns = ["Yes", "No"].map((v) => h("button", { type: "button", className: "choice", "aria-pressed": String(v === yn), onclick: () => {
      picked = v; btns.forEach((b) => b.setAttribute("aria-pressed", String(b.textContent === v))); err.textContent = "";
    } }, v));
    field = [h("div", { className: "choices" }, btns), note];
    field.value = () => picked && (note.value.trim() ? `${picked}, ${note.value.trim()}` : picked);
  } else {
    const box = q.type === "text" ? h("textarea", { id: "f", rows: 3, maxLength: 1000 })
      : h("input", { id: "f", type: q.type === "date" ? "date" : "text", inputMode: q.type === "number" ? "decimal" : undefined, maxLength: 1000 });
    box.value = q.answer; box.setAttribute("aria-labelledby", "q");
    field = [box]; field.value = () => box.value.trim();
  }
  put(from(), h("form", { className: "ask-card", onsubmit: async (ev) => {
    ev.preventDefault();
    const value = field.value();
    if (!value) return void (err.textContent = "Add an answer, or skip this one.");
    next.disabled = true;
    try { await call("PUT", `a/${token}/${q.key}`, { value }); q.answer = value; at++; step(); }
    catch (e) { err.textContent = e.message; next.disabled = false; }
  } },
    data.questions.length > 1 && h("p", { className: "ask-count" }, `Question ${at + 1} of ${data.questions.length}`),
    h("h1", { id: "q" }, q.question), field, err,
    h("div", { className: "row" }, at > 0 && h("button", { type: "button", className: "btn quiet", onclick: () => { at--; step(); } }, "Back"),
      h("button", { type: "button", className: "btn quiet", onclick: () => { at++; step(); } }, "Skip"), next)));
  if (q.type !== "yes_no") document.getElementById("f").focus();
}
function finish() {
  const left = data.questions.filter((q) => !q.answer).length;
  put(from(), h("section", { className: "ask-card" },
    h("h1", {}, left ? `${left} ${left === 1 ? "answer" : "answers"} still to go` : `Thank you, ${data.name}`),
    h("p", {}, left ? "You can close this page and open the same link again later." : `${data.business} has your answers. To change one, open this link again.`),
    h("dl", { className: "recap" }, data.questions.map((q) => [h("dt", {}, q.question), h("dd", {}, q.answer || "Not answered yet")])),
    h("div", { className: "pair" }, h("button", { className: left ? "btn quiet" : "btn", onclick: close }, left ? "Close" : "Done"),
    h("button", { className: left ? "btn" : "btn quiet", onclick: () => { at = left ? data.questions.findIndex((q) => !q.answer) : 0; step(); } }, left ? "Answer now" : "Change answer"))));
}
// Browsers only let a page close itself in some cases, so there is always a clear last screen too.
function close() {
  put(h("section", { className: "ask-card bye" }, h("div", { className: "tick", "aria-hidden": "true" }, "\u2713"), h("h1", {}, "You're all done"),
    h("p", {}, "Your answers are saved. You can close this tab now."),
    h("button", { className: "link", onclick: finish }, "See my answers again")));
  window.close();
}
try {
  data = await call("GET", `a/${token}`);
  document.title = `Questions from ${data.business}`;
  data.questions.every((q) => q.answer) ? finish() : (at = data.questions.findIndex((q) => !q.answer), step());
} catch (e) { put(h("section", { className: "ask-card" }, h("h1", {}, "We could not open this"), h("p", {}, e.message))); }
