// Entry point. Pages come from /public. Everything else goes to the Gapnote database object.
export { Gapnote } from "./gapnote.js";

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/a/")) return env.ASSETS.fetch(new Request(`${url.origin}/answer`, { headers: req.headers }));
    return env.DB.get(env.DB.idFromName("main")).fetch(req);
  },
};
