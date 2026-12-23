// Accounts, notes, questions and answers, kept in SQLite.
import { randomBytes, scryptSync, timingSafeEqual, createHash } from "node:crypto";

const DAY = 864e5;
const rid = (bytes) => randomBytes(bytes).toString("hex");
const hash = (s) => createHash("sha256").update(String(s)).digest("hex");
export const TYPES = ["text", "yes_no", "number", "date"];

export class Bad extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
const text = (v, max, label) => {
  if (v !== undefined && v !== null && typeof v === "object") throw new Bad(`${label} must be text.`);
  const s = String(v ?? "").trim();
  if (s.length > max) throw new Bad(`${label} is too long (${max} characters at most).`);
  return s;
};
const need = (v, max, label) => {
  const s = text(v, max, label);
  if (!s) throw new Bad(`${label} is missing.`);
  return s;
};
const day = (v) => {
  const s = text(v, 10, "Date");
  if (s && (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(Date.parse(s)))) throw new Bad("Date must look like 2027-02-14.");
  return s;
};
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30) || "answer";

export class Store {
  constructor(sql) {
    this.sql = sql;
    this.tries = new Map();
    sql.exec(`
      CREATE TABLE IF NOT EXISTS users (username TEXT PRIMARY KEY, business TEXT, salt TEXT, pass TEXT, mcp_key TEXT UNIQUE);
      CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, username TEXT, until INTEGER);
      CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, owner TEXT, title TEXT, date TEXT, body TEXT, made_by TEXT, updated INTEGER);
      CREATE INDEX IF NOT EXISTS notes_owner ON notes (owner, updated);
      CREATE TABLE IF NOT EXISTS people (id INTEGER PRIMARY KEY, note TEXT, name TEXT, phone TEXT, token TEXT UNIQUE);
      CREATE TABLE IF NOT EXISTS questions (id INTEGER PRIMARY KEY, note TEXT, person INTEGER, key TEXT, text TEXT, type TEXT,
        answer TEXT, answered_by TEXT, answered_at INTEGER, UNIQUE (note, key));
    `);
  }
  all(q, ...a) { return this.sql.exec(q, ...a).toArray(); }
  one(q, ...a) { return this.all(q, ...a)[0]; }

  /* accounts */
  signup({ business, username, password }) {
    business = need(business, 60, "Business name");
    username = need(username, 30, "Username").toLowerCase();
    if (!/^[a-z0-9._-]{3,30}$/.test(username)) throw new Bad("Username needs 3 to 30 letters, numbers, dots or dashes.");
    if (typeof password !== "string" || password.length < 8 || password.length > 200) throw new Bad("Password needs at least 8 characters.");
    if (this.one("SELECT 1 FROM users WHERE username = ?", username)) throw new Bad("That username is taken.");
    const salt = rid(16);
    this.sql.exec("INSERT INTO users VALUES (?, ?, ?, ?, ?)", username, business, salt, scryptSync(password, salt, 32).toString("hex"), rid(24));
    return this.user(username);
  }
  login({ username, password }) {
    const name = text(username, 60, "Username").toLowerCase();
    const t = this.tries.get(name);
    const recent = t && t.until > Date.now() ? t : { n: 0, until: Date.now() + 15 * 6e4 };
    if (recent.n >= 10) throw new Bad("Too many tries. Wait 15 minutes and try again.", 429);
    const u = this.user(name);
    const got = scryptSync(String(password ?? "").slice(0, 200), u?.salt ?? "none", 32);
    if (!u || !timingSafeEqual(got, Buffer.from(u.pass, "hex"))) {
      if (this.tries.size > 5000) this.tries.clear();
      this.tries.set(name, { ...recent, n: recent.n + 1 });
      throw new Bad("Username or password is wrong.", 401);
    }
    this.tries.delete(name);
    return u;
  }
  user(username) { return this.one("SELECT * FROM users WHERE username = ?", username); }
  startSession(username) {
    const token = rid(32);
    this.sql.exec("DELETE FROM sessions WHERE until < ?", Date.now());
    this.sql.exec("INSERT INTO sessions VALUES (?, ?, ?)", hash(token), username, Date.now() + 30 * DAY);
    return token;
  }
  endSession(token) { this.sql.exec("DELETE FROM sessions WHERE id = ?", hash(token)); }
  bySession(token) {
    const s = token && this.one("SELECT * FROM sessions WHERE id = ? AND until > ?", hash(token), Date.now());
    return s && this.user(s.username);
  }
  byKey(key) { return this.one("SELECT * FROM users WHERE mcp_key = ?", key); }
  resetKey(username) {
    this.sql.exec("UPDATE users SET mcp_key = ? WHERE username = ?", rid(24), username);
    return this.user(username);
  }

  /* notes */
  note(owner, id) {
    const n = this.one("SELECT * FROM notes WHERE id = ? AND owner = ?", String(id ?? ""), owner);
    if (!n) throw new Bad("Note not found.", 404);
    return n;
  }
  create(owner, { title, date, body, people = [] }, madeBy) {
    if (!Array.isArray(people)) throw new Bad("people must be a list.");
    const id = rid(8);
    this.sql.exec("INSERT INTO notes VALUES (?, ?, ?, ?, ?, ?, ?)", id, owner, need(title, 120, "Title"), day(date), text(body, 20000, "Note"), madeBy, Date.now());
    try {
      for (const p of people) {
        if (!Array.isArray(p?.questions) || !p.questions.length) throw new Bad("Each person needs at least one question.");
        for (const q of p.questions) this.ask(id, { person: p.name, phone: p.phone, ...q });
      }
    } catch (err) { this.wipe(id); throw err; }
    return id;
  }
  edit(owner, id, { title, date, body }) {
    const n = this.note(owner, id);
    this.sql.exec("UPDATE notes SET title = ?, date = ?, body = ?, updated = ? WHERE id = ?",
      title === undefined ? n.title : need(title, 120, "Title"), date === undefined ? n.date : day(date),
      body === undefined ? n.body : text(body, 20000, "Note"), Date.now(), id);
  }
  wipe(id) { for (const [t, c] of [["questions", "note"], ["people", "note"], ["notes", "id"]]) this.sql.exec(`DELETE FROM ${t} WHERE ${c} = ?`, id); }
  touch(id) { this.sql.exec("UPDATE notes SET updated = ? WHERE id = ?", Date.now(), id); }

  /* questions */
  ask(note, { person, phone, key, question, type }) {
    person = need(person, 60, "Person"); question = need(question, 300, "Question"); key = need(key, 40, "Key");
    if (!/^[a-z0-9_]+$/.test(key)) throw new Bad(`Key "${key}" can only use small letters, numbers and _.`);
    if (this.one("SELECT 1 FROM questions WHERE note = ? AND key = ?", note, key)) throw new Bad(`The key "${key}" is used twice in this note.`);
    if (this.one("SELECT COUNT(*) AS n FROM questions WHERE note = ?", note).n >= 100) throw new Bad("A note can hold 100 questions at most.");
    const tel = text(phone, 30, "Phone").replace(/\D/g, "").slice(0, 15);
    let p = this.all("SELECT * FROM people WHERE note = ?", note).find((x) => x.name.toLowerCase() === person.toLowerCase());
    if (!p) p = this.one("INSERT INTO people (note, name, phone, token) VALUES (?, ?, ?, ?) RETURNING *", note, person, tel, rid(12));
    else if (tel) this.sql.exec("UPDATE people SET phone = ? WHERE id = ?", tel, p.id);
    this.sql.exec("INSERT INTO questions (note, person, key, text, type) VALUES (?, ?, ?, ?, ?)", note, p.id, key, question, TYPES.includes(type) ? type : "text");
  }
  askFromApp(owner, id, q) {
    const n = this.note(owner, id);
    const base = slug(need(q.question, 300, "Question"));
    let key = base;
    for (let i = 2; this.one("SELECT 1 FROM questions WHERE note = ? AND key = ?", id, key); i++) key = `${base}_${i}`;
    this.ask(id, { ...q, key });
    this.edit(owner, id, { body: `${n.body}\n- ${text(q.person, 60, "Person")}: ${text(q.question, 300, "Question")} [[${key}]]`.trim() });
  }
  question(note, key) {
    const q = this.one("SELECT * FROM questions WHERE note = ? AND key = ?", note, String(key));
    if (!q) throw new Bad(`There is no question "${key}" in this note.`, 404);
    return q;
  }
  reword(note, key, words) {
    this.sql.exec("UPDATE questions SET text = ? WHERE id = ?", need(words, 300, "Question"), this.question(note, key).id);
    this.touch(note);
  }
  drop(owner, note, key) {
    const n = this.note(owner, note), q = this.question(note, key);
    this.sql.exec("DELETE FROM questions WHERE id = ?", q.id);
    this.sql.exec("DELETE FROM people WHERE id = ? AND NOT EXISTS (SELECT 1 FROM questions WHERE person = people.id)", q.person);
    // Leave a known answer in the note as plain words; remove an empty blank.
    this.edit(owner, note, { body: n.body.replaceAll(`[[${key}]]`, () => q.answer ?? "") });
  }
  answer(note, key, value, by) {
    const v = text(value, 1000, "Answer");
    this.sql.exec("UPDATE questions SET answer = ?, answered_by = ?, answered_at = ? WHERE id = ?", v || null, v ? by : null, v ? Date.now() : null, this.question(note, key).id);
    this.touch(note);
  }

  /* what one answering person sees */
  link(token) {
    const p = this.one("SELECT * FROM people WHERE token = ?", token);
    const n = p && this.one("SELECT * FROM notes WHERE id = ?", p.note);
    if (!n) throw new Bad("This link no longer works. Ask the person who sent it for a new one.", 404);
    return { person: p, note: n, business: this.user(n.owner)?.business ?? "", questions: this.all("SELECT * FROM questions WHERE person = ? ORDER BY id", p.id) };
  }

  /* what the planner and Claude see */
  view(n, origin) {
    const qs = this.all("SELECT * FROM questions WHERE note = ? ORDER BY id", n.id);
    const done = qs.filter((q) => q.answer).length;
    return {
      id: n.id, title: n.title, date: n.date, body: n.body, made_by: n.made_by, updated: n.updated,
      total: qs.length, answered: done, percent: qs.length ? Math.round((done / qs.length) * 100) : 0,
      people: this.all("SELECT * FROM people WHERE note = ? ORDER BY id", n.id).map((p) => ({
        name: p.name, phone: p.phone, link: `${origin}/a/${p.token}`,
        questions: qs.filter((q) => q.person === p.id).map((q) => ({
          key: q.key, question: q.text, type: q.type, answer: q.answer, answered_by: q.answered_by, answered_at: q.answered_at })),
      })),
    };
  }
  list(owner, origin) { return this.all("SELECT * FROM notes WHERE owner = ? ORDER BY updated DESC LIMIT 200", owner).map((n) => this.view(n, origin)); }
}
