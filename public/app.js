import { h, call, niceDate, niceAnswer } from "./ui.js";
const app = document.getElementById("app"), toastEl = document.getElementById("toast");
let me = null, note = null, notes = null, editing = false, timer, toastTimer;

function toast(t) { toastEl.textContent = t; toastEl.className = "on"; clearTimeout(toastTimer); toastTimer = setTimeout(() => (toastEl.className = ""), 3500); }
async function copy(t, msg) { try { await navigator.clipboard.writeText(t); toast(msg); } catch { prompt("Copy this:", t); } }
const go = (to) => (location.hash = to);
const attempt = (fn) => async (ev) => { ev?.preventDefault?.(); try { await fn(ev); } catch (e) { if (e.status === 401 && me) { me = null; route(); } else toast(e.message); } };
const bar = (n) => h("div", { className: "bar", role: "progressbar", "aria-label": "Answers in", "aria-valuenow": n.percent, "aria-valuemin": 0, "aria-valuemax": 100 },
  n.people.flatMap((p) => p.questions).map((q) => h("i", { className: q.answer ? "in" : "" })));
const count = (n) => n.total ? `${n.answered} of ${n.total} answers in` : "No questions yet";
const waiting = (n) => n.people.filter((p) => p.questions.some((q) => !q.answer)).map((p) => p.name);

function shell(...kids) {
  app.replaceChildren(h("header", { className: "top" }, h("a", { href: "#/", className: "logo" }, h("img", { src: "/icon.svg", alt: "" }), "Gapnote"),
    h("nav", {}, h("a", { href: "#/" }, "My notes"), h("a", { href: "#/connect" }, "Connect Claude"), h("button", { className: "link", onclick: attempt(async () => { await call("POST", "logout", {}); me = null; go("/"); route(); }) }, "Log out"))),
    h("main", {}, kids));
}

function door(mode = "login") {
  const up = mode === "signup", err = h("p", { className: "error", role: "alert" });
  const f = (name, label, type, auto) => h("label", {}, label, h("input", { name, type, autocomplete: auto, required: true }));
  app.replaceChildren(h("main", { className: "door" },
    h("section", { className: "pitch" }, h("p", { className: "logo" }, h("img", { src: "/icon.svg", alt: "" }), "Gapnote"),
      h("h1", {}, "The note that finds its own missing answers."),
      h("div", { className: "sheet mini", "aria-hidden": "true" }, h("p", {}, "Price per plate: ", h("span", { className: "blank in" }, "₹1,250")), h("p", {}, "Guest count: ", h("span", { className: "blank" }, "Bride's family")), h("p", {}, "Stage size: ", h("span", { className: "blank" }, "Decorator"))),
      h("p", {}, "Tell Claude your messy notes. Gapnote gives each person a link with only their questions, and fills in the blanks as they answer.")),
    h("form", { className: "card", onsubmit: async (ev) => {
      ev.preventDefault(); err.textContent = "";
      try { me = await call("POST", mode, Object.fromEntries(new FormData(ev.target))); up ? go("/connect") : 0; route(); } catch (e) { err.textContent = e.message; }
    } }, h("h2", {}, up ? "Create your account" : "Log in"),
      up && f("business", "Business name", "text", "organization"), f("username", "Username", "text", "username"),
      f("password", up ? "Password (8 characters or more)" : "Password", "password", up ? "new-password" : "current-password"), err,
      h("button", { className: "btn big" }, up ? "Create account" : "Log in"),
      h("button", { type: "button", className: "link", onclick: () => door(up ? "login" : "signup") }, up ? "I already have an account" : "Create an account"))));
}

const EXAMPLE = "Save this to Gapnote: Sharma wedding, 14 Feb 2027, Jaipur. About 400 guests but the bride's family hasn't confirmed. Caterer needs to send the per-plate price and say if Jain food is possible. Decorator hasn't shared the stage size. Hotel must confirm the number of rooms and check-in time. DJ needs to tell us his power requirement.";

async function remove(n) {
  if (!confirm(`Delete "${n.title}" and all its answers? The links you sent will stop working. This cannot be undone.`)) return false;
  await call("DELETE", `notes/${n.id}`);
  return true;
}

function home() {
  const first = !notes.length;
  shell(h("div", { className: "head" }, h("h1", {}, me.business), h("button", { className: "btn", onclick: attempt(async () => {
      const title = prompt("Name this note, such as Sharma wedding"); if (title?.trim()) go(`/note/${(await call("POST", "notes", { title })).id}`);
    }) }, "New note")),
    first ? h("section", { className: "card empty" }, h("h2", {}, "Start from Claude"), h("p", {}, "Connect Claude once, then send it your messy notes. Try this one:"),
        h("blockquote", {}, EXAMPLE), h("div", { className: "row" }, h("a", { className: "btn", href: "#/connect" }, "Connect Claude"), h("button", { className: "btn quiet", onclick: () => copy(EXAMPLE, "Example copied") }, "Copy example")))
      : h("ul", { className: "list" }, notes.map((n) => h("li", {}, h("a", { href: `#/note/${n.id}` },
          h("div", {}, h("h2", {}, n.title), h("p", {}, [niceDate(n.date), waiting(n).length ? `Waiting on ${waiting(n).join(", ")}` : n.total ? "Everything is in" : ""].filter(Boolean).join(" · "))),
          h("div", { className: "prog" }, bar(n), h("span", {}, count(n)))),
          h("button", { className: "btn quiet del", "aria-label": `Delete ${n.title}`, onclick: attempt(async () => { if (await remove(n)) { notes = notes.filter((x) => x.id !== n.id); home(); toast("Note deleted"); } }) }, "Delete")))));
}

function connect() {
  shell(h("div", { className: "head" }, h("h1", {}, "Connect Claude")), h("section", { className: "card narrow" },
    h("p", {}, "You only do this once."),
    h("ol", { className: "steps" },
      h("li", {}, "Copy your private connection link.", h("div", { className: "copybox" }, h("code", {}, me.mcp), h("button", { className: "btn", onclick: () => copy(me.mcp, "Link copied") }, "Copy link"))),
      h("li", {}, "In Claude, open Customize, then Connectors. Press Add, choose Add custom connector, name it Gapnote and paste the link."),
      h("li", {}, "In a new chat, send Claude your notes.", h("div", { className: "copybox" }, h("p", {}, EXAMPLE), h("button", { className: "btn quiet", onclick: () => copy(EXAMPLE, "Example copied") }, "Copy example"))),
      h("li", {}, "See the note Claude made. It appears a few seconds after Claude saves it.", h("div", { className: "row step-go" }, h("a", { className: "btn big", href: "#/" }, "Open my notes")))),
    h("p", { className: "small" }, "Anyone with this link can read and change your notes. If it gets out, make a new one and connect again."),
    h("button", { className: "link", onclick: attempt(async () => { if (confirm("Make a new link? The old one stops working in Claude.")) { me = await call("POST", "reset-link", {}); connect(); toast("New link ready"); } }) }, "Make a new link")));
}

function paper(n, fresh) {
  const qs = Object.fromEntries(n.people.flatMap((p) => p.questions.map((q) => [q.key, { ...q, who: p.name }])));
  const line = (s) => s.split(/(\[\[[a-z0-9_]+\]\])/).map((part) => {
    const q = qs[/^\[\[(.+)\]\]$/.exec(part)?.[1]];
    if (!q) return part;
    return h("span", { className: `blank ${q.answer ? "in" : ""} ${fresh.has(q.key) ? "fresh" : ""}`, title: q.question }, q.answer ? niceAnswer(q) : q.who);
  });
  const out = [];
  for (const raw of n.body.split("\n")) {
    const s = raw.trim(); if (!s) continue;
    if (s.startsWith("#")) out.push(h("h3", {}, line(s.replace(/^#+\s*/, ""))));
    else if (/^[-*] /.test(s)) { if (out.at(-1)?.tagName !== "UL") out.push(h("ul")); out.at(-1).append(h("li", {}, line(s.slice(2)))); }
    else out.push(h("p", {}, line(s)));
  }
  return out.length ? out : [h("p", { className: "small" }, "This note is empty. Press Edit note to write in it, or add a question.")];
}

function noteView(fresh = new Set()) {
  const n = note, save = (method, path, body) => attempt(async () => { note = await call(method, `notes/${n.id}${path}`, body); noteView(); })();
  const box = h("textarea", { className: "editor", value: n.body, "aria-label": "Note text" });
  // One place for every link, with the people we are still waiting for first.
  const sendBox = () => n.people.length > 0 && h("section", { className: "card send" },
    h("h2", {}, waiting(n).length ? "Send each person their link" : "Everyone has answered"),
    h("p", { className: "small" }, waiting(n).length ? "They tap it and answer on their phone. No app and no login. Their answers appear in the note below." : "They can open the same link again to change an answer."),
    h("ul", {}, [...n.people].sort((a, b) => a.questions.every((q) => q.answer) - b.questions.every((q) => q.answer)).map((p) => {
      const left = p.questions.filter((q) => !q.answer).length;
      return h("li", {}, h("div", { className: "send-who" }, h("strong", {}, p.name), h("span", { className: `status ${left ? "" : "in"}` }, left ? `${left} ${left === 1 ? "answer" : "answers"} missing` : "All answered")),
        h("div", { className: "row send-btns" }, left > 0 && h("a", { className: "btn wa", href: wa(p), target: "_blank", rel: "noopener", "aria-label": `Send ${p.name} the link on WhatsApp` }, "WhatsApp"),
          h("button", { className: `btn ${left ? "" : "quiet"}`, "aria-label": `Copy ${p.name}'s link`, onclick: () => copy(p.link, `${p.name}'s link copied. Paste it in any chat.`) }, "Copy link"),
          h("a", { className: "btn quiet", href: p.link, target: "_blank", rel: "noopener", "aria-label": `Open ${p.name}'s page` }, "Open")));
    })));
  const wa = (p) => `https://wa.me/${p.phone}?text=${encodeURIComponent(`Hi ${p.name}, ${p.questions.filter((q) => !q.answer).length === 1 ? "one quick question" : "a few quick questions"} about ${n.title}. Please answer here, no login needed: ${p.link}`)}`;
  shell(h("a", { href: "#/", className: "back" }, "All notes"),
    h("div", { className: "head note-head" }, h("div", {},
      h("input", { className: "title", value: n.title, "aria-label": "Title", maxLength: 120, onchange: (e) => save("PATCH", "", { title: e.target.value }) }),
      h("p", { className: "meta" }, h("input", { type: "date", value: n.date, "aria-label": "Date", onchange: (e) => save("PATCH", "", { date: e.target.value }) }), n.made_by === "claude" && h("span", { className: "tag" }, "Created from Claude"))),
      h("div", { className: "score" }, h("strong", {}, `${n.percent}%`), h("span", {}, count(n)))), bar(n), sendBox(),
    h("div", { className: "cols" },
      h("section", { className: "sheet" }, h("div", { className: "sheet-top" }, h("h2", {}, "Note"),
          editing ? h("div", { className: "row" }, h("button", { className: "btn quiet", onclick: () => { editing = false; noteView(); } }, "Cancel"), h("button", { className: "btn", onclick: () => { editing = false; save("PATCH", "", { body: box.value }); } }, "Save note"))
            : h("button", { className: "btn quiet", onclick: () => { editing = true; noteView(); } }, "Edit note")),
        editing ? [box, h("p", { className: "small" }, "Text in [[double brackets]] is a blank. Keep it where the answer should appear.")] : paper(n, fresh)),
      h("section", { className: "people" }, h("h2", {}, "Who has the answers"),
        n.people.map((p) => { const left = p.questions.filter((q) => !q.answer).length; return h("article", { className: "card person" },
          h("div", { className: "person-top" }, h("h3", {}, p.name), h("span", { className: `status ${left ? "" : "in"}` }, left ? `${p.questions.length - left} of ${p.questions.length} in` : "All in")),
          h("ul", {}, p.questions.map((q) => h("li", {}, h("p", {}, q.question),
            h("p", { className: `ans ${q.answer ? "in" : ""}` }, q.answer ? niceAnswer(q) : "Waiting", q.answered_by === "you" && h("small", {}, " added by you")),
            h("div", { className: "mini-row" },
              h("button", { className: "link", onclick: () => { const v = prompt(q.question, q.answer ?? ""); if (v !== null) save("PUT", `/answers/${q.key}`, { value: v }); } }, q.answer ? "Change answer" : "Type answer"),
              h("button", { className: "link", onclick: () => { const v = prompt("Change the question", q.question); if (v?.trim()) save("PATCH", `/questions/${q.key}`, { question: v }); } }, "Edit question"),
              h("button", { className: "link", onclick: () => confirm("Remove this question?") && save("DELETE", `/questions/${q.key}`) }, "Remove"))))),
        ); }),
        h("details", { className: "card" }, h("summary", {}, "Ask someone else"), h("form", { onsubmit: (ev) => { ev.preventDefault(); save("POST", "/questions", Object.fromEntries(new FormData(ev.target))); } },
          h("label", {}, "Who knows this?", h("input", { name: "person", required: true, maxLength: 60, placeholder: "Photographer" })),
          h("label", {}, "Question", h("input", { name: "question", required: true, maxLength: 300, placeholder: "What time will you arrive?" })),
          h("label", {}, "Answer type", h("select", { name: "type" }, [["text", "Words"], ["yes_no", "Yes or no"], ["number", "Number"], ["date", "Date"]].map(([value, t]) => h("option", { value }, t)))),
          h("button", { className: "btn" }, "Add question"))),
        h("button", { className: "link danger", onclick: attempt(async () => { if (await remove(n)) { go("/"); toast("Note deleted"); } }) }, "Delete this note"))));
  if (editing) box.focus();
}

// Look for new answers and new notes every 3 seconds, but never while someone is typing.
const busy = () => editing || document.hidden || ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName) || document.querySelector("details[open]");
const answersOf = (n) => new Map(n.people.flatMap((p) => p.questions.map((q) => [q.key, q.answer])));
async function poll(where) {
  if (busy()) return;
  try {
    if (where.startsWith("#/note/")) {
      const next = await call("GET", `notes/${where.slice(7)}`);
      if (location.hash !== where || busy() || next.updated === note?.updated) return;
      const old = answersOf(note), fresh = new Set([...answersOf(next)].filter(([k, v]) => v && v !== old.get(k)).map(([k]) => k));
      note = next; noteView(fresh);
    } else if (where === "" || where === "#/") {
      const next = await call("GET", "notes");
      if (location.hash === where && JSON.stringify(next) !== JSON.stringify(notes)) { notes = next; home(); }
    }
  } catch { /* try again on the next round */ }
}

async function route() {
  clearInterval(timer); editing = false;
  if (!me) { try { me = await call("GET", "me"); } catch { return door(); } }
  const where = location.hash;
  try {
    if (where === "#/connect") return connect();
    if (where.startsWith("#/note/")) { note = await call("GET", `notes/${where.slice(7)}`); if (location.hash !== where) return; noteView(); }
    else { notes = await call("GET", "notes"); if (location.hash !== where) return; home(); }
    timer = setInterval(() => poll(where), 3000);
  } catch (e) { if (e.status === 401) { me = null; door(); } else shell(h("section", { className: "card narrow" }, h("h1", {}, "We could not open this"), h("p", {}, e.message), h("a", { className: "btn", href: "#/" }, "All notes"))); }
}
addEventListener("hashchange", () => { scrollTo(0, 0); route(); });
route();
