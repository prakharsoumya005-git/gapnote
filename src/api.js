// The app's own API, used by the planner's screen and by the answer links.
import { Bad } from "./store.js";

const json = (data, headers = {}) => Response.json(data, { headers: { "cache-control": "no-store", ...headers } });
const cookie = (value, age, url) =>
  `gapnote=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${url.protocol === "https:" ? "; Secure" : ""}`;

export async function api(req, store) {
  const url = new URL(req.url), origin = url.origin, m = req.method;
  const [a, b, c, e] = url.pathname.replace(/^\/api\//, "").split("/");
  let body = {};
  if (m !== "GET" && m !== "DELETE") {
    if (!req.headers.get("content-type")?.startsWith("application/json")) throw new Bad("Send JSON.", 415);
    body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") throw new Bad("That request could not be read.");
  }

  // Answer links: no login, and only that person's own questions.
  if (a === "a" && b) {
    const { person, note, business, questions } = store.link(b);
    if (m === "GET") return json({ business, title: note.title, date: note.date, name: person.name,
      questions: questions.map((q) => ({ key: q.key, question: q.text, type: q.type, answer: q.answer ?? "" })) });
    if (m === "PUT" && questions.some((q) => q.key === c)) {
      store.answer(note.id, c, body.value, person.name);
      return json({ ok: true });
    }
    throw new Bad("Question not found.", 404);
  }

  const me = (u) => ({ business: u.business, username: u.username, mcp: `${origin}/mcp/${u.mcp_key}` });
  if (m === "POST" && (a === "signup" || a === "login")) {
    const u = store[a](body);
    return json(me(u), { "set-cookie": cookie(store.startSession(u.username), 30 * 86400, url) });
  }

  const token = (req.headers.get("cookie") ?? "").match(/(?:^|;\s*)gapnote=([a-f0-9]{64})/)?.[1];
  const user = store.bySession(token);
  if (!user) throw new Bad("Please log in.", 401);
  const owner = user.username;
  if (a === "me" && m === "GET") return json(me(user));
  if (a === "logout" && m === "POST") { store.endSession(token); return json({ ok: true }, { "set-cookie": cookie("", 0, url) }); }
  if (a === "reset-link" && m === "POST") return json(me(store.resetKey(owner)));

  if (a === "notes") {
    if (!b && m === "GET") return json(store.list(owner, origin));
    let id = b;
    if (!b && m === "POST") id = store.create(owner, { title: body.title, date: body.date }, "you");
    else {
      store.note(owner, id);
      const does = `${m} ${c ?? ""}${e ? "/key" : ""}`.trim();
      if (does === "DELETE") { store.wipe(id); return json({ ok: true }); }
      else if (does === "PATCH") store.edit(owner, id, body);
      else if (does === "POST questions") store.askFromApp(owner, id, body);
      else if (does === "PATCH questions/key") store.reword(id, e, body.question);
      else if (does === "DELETE questions/key") store.drop(owner, id, e);
      else if (does === "PUT answers/key") store.answer(id, e, body.value, "you");
      else if (does !== "GET") throw new Bad("Not found.", 404);
    }
    return json(store.view(store.note(owner, id), origin));
  }
  throw new Bad("Not found.", 404);
}
