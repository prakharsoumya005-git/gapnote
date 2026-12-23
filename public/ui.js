// Tiny helpers. Text always goes in as text, never as HTML, so nobody's answer can run code.
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== "list" && k !== "form") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat(9).filter((k) => k !== null && k !== undefined && k !== false));
  return el;
}
export async function call(method, path, body) {
  let r;
  try {
    r = await fetch(`/api/${path}`, { method, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
  } catch { throw new Error("No internet connection. Try again."); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error ?? "Something went wrong. Try again."), { status: r.status });
  return data;
}
export const niceDate = (d) => d ? new Date(`${d}T00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";
export const niceAnswer = (q) => q.type === "date" && /^\d{4}-\d\d-\d\d$/.test(q.answer) ? niceDate(q.answer) : q.answer;
