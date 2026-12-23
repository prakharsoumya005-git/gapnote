// Checks the full flow against a running app: npm run dev, then npm test in a second window.
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
const base = process.argv[2] ?? "http://localhost:8888";
const web = async (method, path, body, cookie) => { const r = await fetch(`${base}/api/${path}`, { method, headers: { ...(body && { "content-type": "application/json" }), ...(cookie && { cookie }) }, body: body && JSON.stringify(body) }); return { status: r.status, data: await r.json(), cookie: r.headers.get("set-cookie")?.split(";")[0] }; };
const ok = (t) => console.log("ok  ", t);
const newUser = async (n) => web("POST", "signup", { business: n, username: `${n.toLowerCase()}-${Date.now()}`, password: "test-pass-123" });

const a = await newUser("Asha"), b = await newUser("Bala");
assert.equal(a.status, 200); ok("sign up");
assert.equal((await web("POST", "login", { username: a.data.username, password: "wrong-pass" })).status, 401); ok("wrong password refused");
const claude = new Client({ name: "test", version: "1" });
await claude.connect(new StreamableHTTPClientTransport(new URL(a.data.mcp.replace(/^https?:\/\/[^/]+/, base))));
assert.equal((await claude.listTools()).tools.length, 4); ok("Claude connects and sees 4 actions");
const use = async (name, args = {}) => { const r = await claude.callTool({ name, arguments: args }); return r.isError ? { error: r.content[0].text } : JSON.parse(r.content[0].text); };
const wedding = { title: "Sharma wedding", date: "2027-02-14", body: "# Venue\n- Rooms: [[rooms]]\n# Food\n- Per plate: [[price]]\n- Jain food: [[jain]]",
  people: [{ name: "Hotel", questions: [{ key: "rooms", question: "How many rooms?", type: "number" }] }, { name: "Caterer", phone: "+91 98000 00000", questions: [{ key: "price", question: "Price per plate?" }, { key: "jain", question: "Is Jain food possible?", type: "yes_no" }] }] };
const n = await use("create_note", wedding);
assert.equal(n.total, 3); assert.equal(n.percent, 0); ok("Claude creates a note");
assert.equal((await web("GET", `notes/${n.id}`, null, a.cookie)).data.title, "Sharma wedding"); ok("it is in the app");
await web("PATCH", `notes/${n.id}`, { title: "Sharma wedding, Jaipur" }, a.cookie);
assert.equal((await use("get_note", { note_id: n.id })).title, "Sharma wedding, Jaipur"); ok("a person edits it, and Claude sees the edit");
const t = Object.fromEntries(n.people.map((p) => [p.name, p.link.split("/a/")[1]]));
const seen = (await web("GET", `a/${t.Caterer}`)).data;
assert.deepEqual(seen.questions.map((q) => q.key), ["price", "jain"]); assert.ok(!JSON.stringify(seen).includes("rooms")); ok("the caterer sees only his own questions");
assert.equal((await web("PUT", `a/${t.Caterer}/rooms`, { value: "5" })).status, 404); ok("he cannot answer someone else's");
await Promise.all([web("PUT", `a/${t.Caterer}/price`, { value: "₹1,250" }), web("PUT", `a/${t.Hotel}/rooms`, { value: "60" })]);
const l = await use("list_notes"); assert.equal(l[0].answered, 2); assert.deepEqual(l[0].waiting_on, ["Caterer"]); ok("two people answer at once, and Claude sees who is left");
assert.ok((await use("create_note", { ...wedding, people: [wedding.people[0], wedding.people[0]] })).error); assert.equal((await use("list_notes")).length, 1); ok("a bad note is refused and leaves nothing behind");
const u = await use("update_note", { note_id: n.id, body: wedding.body + "\n- DJ power: [[power]]", add_questions: [{ person: "DJ", key: "power", question: "Power needed?" }], record_answers: [{ key: "jain", value: "Yes" }] });
assert.equal(u.total, 4); assert.equal(u.answered, 3); ok("Claude adds a question and records an answer");
for (const r of [await web("GET", `notes/${n.id}`, null, b.cookie), await web("DELETE", `notes/${n.id}`, null, b.cookie)]) assert.equal(r.status, 404); assert.equal((await web("GET", "notes")).status, 401); ok("other accounts and strangers are kept out");
await web("DELETE", `notes/${n.id}/questions/price`, null, a.cookie); assert.match((await use("get_note", { note_id: n.id })).body, /Per plate: ₹1,250/); ok("removing a question keeps its answer in the note");
await web("POST", "reset-link", {}, a.cookie); await assert.rejects(claude.listTools()); ok("an old connection link stops working after a reset");
await web("DELETE", `notes/${n.id}`, null, a.cookie); assert.equal((await web("GET", `a/${t.Hotel}`)).status, 404); ok("deleting a note kills its links");
console.log("\nAll checks passed.");
